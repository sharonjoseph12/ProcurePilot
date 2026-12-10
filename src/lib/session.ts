import { randomUUID } from "node:crypto";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { and, eq, gt, isNull, lt, ne } from "drizzle-orm";
import { getDb } from "./db";
import { loginAttempts, organizations, sessions, users, type Role } from "./db/schema";
import { hashSessionToken, newSessionToken } from "./auth";

export const SESSION_COOKIE = "pp_session";
const SESSION_DAYS = 30;
const ATTEMPT_WINDOW_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS = 10;

export type SessionUser = {
  id: string;
  orgId: string;
  name: string;
  email: string;
  role: Role;
  orgName: string;
};

function cookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production" && process.env.SESSION_COOKIE_SECURE !== "false",
    path: "/",
    maxAge: SESSION_DAYS * 24 * 60 * 60,
  };
}

export async function createSession(userId: string): Promise<void> {
  const token = newSessionToken();
  const now = new Date();
  const expires = new Date(now.getTime() + SESSION_DAYS * 24 * 60 * 60 * 1000);

  getDb()
    .insert(sessions)
    .values({
      id: hashSessionToken(token),
      userId,
      expiresAt: expires.toISOString(),
      createdAt: now.toISOString(),
    })
    .run();

  (await cookies()).set(SESSION_COOKIE, token, cookieOptions());
}

export const getSessionUser = cache(async (): Promise<SessionUser | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;

  const row = getDb()
    .select({
      id: users.id,
      orgId: users.orgId,
      name: users.name,
      email: users.email,
      role: users.role,
      orgName: organizations.name,
    })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .innerJoin(organizations, eq(organizations.id, users.orgId))
    .where(
      and(
        eq(sessions.id, hashSessionToken(token)),
        gt(sessions.expiresAt, new Date().toISOString()),
        isNull(users.disabledAt),
      ),
    )
    .get();

  return row ?? null;
});

export async function requireUser(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  return user;
}

export async function requireOwner(): Promise<SessionUser> {
  const user = await requireUser();
  if (user.role !== "owner") redirect("/app/settings?error=owner-only");
  return user;
}

export async function getActiveSessionTokenHash(): Promise<string | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  return token ? hashSessionToken(token) : null;
}

export function revokeAllUserSessions(userId: string): void {
  getDb().delete(sessions).where(eq(sessions.userId, userId)).run();
}

export function revokeOtherUserSessions(userId: string, keepTokenHash: string): number {
  const res = getDb()
    .delete(sessions)
    .where(and(eq(sessions.userId, userId), ne(sessions.id, keepTokenHash)))
    .run();
  return res.changes;
}

export async function destroySession(): Promise<void> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (token) {
    getDb().delete(sessions).where(eq(sessions.id, hashSessionToken(token))).run();
  }
  store.delete(SESSION_COOKIE);
}

function attemptKey(email: string, clientKey: string): string {
  return clientKey ? `${email}|${clientKey}` : email;
}

export function isLoginBlocked(email: string, clientKey = ""): boolean {
  const cutoff = new Date(Date.now() - ATTEMPT_WINDOW_MS).toISOString();
  const rows = getDb()
    .select({ id: loginAttempts.id })
    .from(loginAttempts)
    .where(
      and(
        eq(loginAttempts.email, attemptKey(email, clientKey)),
        gt(loginAttempts.createdAt, cutoff),
      ),
    )
    .all();
  return rows.length >= MAX_ATTEMPTS;
}

export function recordFailedLogin(email: string, clientKey = ""): void {
  const cutoff = new Date(Date.now() - ATTEMPT_WINDOW_MS).toISOString();
  const db = getDb();
  db.delete(loginAttempts).where(lt(loginAttempts.createdAt, cutoff)).run();
  db.insert(loginAttempts)
    .values({
      id: randomUUID(),
      email: attemptKey(email, clientKey),
      createdAt: new Date().toISOString(),
    })
    .run();
}

export function clearLoginAttempts(email: string, clientKey = ""): void {
  const db = getDb();
  db.delete(loginAttempts).where(eq(loginAttempts.email, email)).run();
  const keyed = attemptKey(email, clientKey);
  if (keyed !== email) {
    db.delete(loginAttempts).where(eq(loginAttempts.email, keyed)).run();
  }
}
