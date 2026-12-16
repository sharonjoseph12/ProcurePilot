"use server";

import { createHash, randomUUID } from "node:crypto";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { organizations, users } from "@/lib/db/schema";
import { hashPassword, verifyPassword } from "@/lib/auth";
import {
  clearLoginAttempts,
  createSession,
  destroySession,
  isLoginBlocked,
  recordFailedLogin,
} from "@/lib/session";
import { loginSchema, parseForm, registerSchema } from "@/lib/validation";
import { actionError, type ActionState } from "@/lib/action-state";
import { writeAudit } from "@/lib/audit";

// Valid scrypt-shaped value so a missing account costs the same as a wrong password.
const DUMMY_HASH =
  "scrypt$16384$8$1$AAAAAAAAAAAAAAAAAAAAAA==$" +
  "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA==";

export async function register(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  return createWorkspace(formData, false);
}

async function createWorkspace(formData: FormData, demo: boolean): Promise<ActionState> {
  const parsed = parseForm(registerSchema, formData);
  if (!parsed.ok) return parsed;

  const { orgName, name, password } = parsed.data;
  const email = parsed.data.email.toLowerCase();
  const db = getDb();

  if (db.select({ id: users.id }).from(users).where(eq(users.email, email)).get()) {
    return actionError("An account with this email already exists.", {
      email: "This email is already registered.",
    });
  }

  const examples = demo && process.env.NODE_ENV === "development"
    ? await import("@/lib/demo-workspace")
    : null;
  const passwordHash = await hashPassword(password);
  const now = new Date().toISOString();
  const orgId = randomUUID();
  const userId = randomUUID();

  try {
    db.transaction((tx) => {
      tx.insert(organizations)
        .values({
          id: orgId,
          name: orgName,
          industry: "",
          city: "",
          state: "",
          gstin: "",
          approvalThresholdPaise: 0,
          createdAt: now,
        })
        .run();
      tx.insert(users)
        .values({
          id: userId,
          orgId,
          name,
          email,
          passwordHash,
          role: "owner",
          createdAt: now,
        })
        .run();
      examples?.populateDemo(tx, orgId, userId);
      writeAudit(tx, {
        orgId,
        userId,
        action: "auth.register",
        entityType: "organization",
        entityId: orgId,
        detail: { orgName },
      });
    });
  } catch {
    return actionError("Could not create the account. Please try again.");
  }

  await createSession(userId);
  redirect("/app");
}

export async function demoLogin(): Promise<ActionState> {
  if (process.env.NODE_ENV !== "development") {
    return actionError("Demo sign-in is available in development only.");
  }

  const password = randomUUID();
  const form = new FormData();
  form.set("orgName", "Demo workspace");
  form.set("name", "Demo owner");
  form.set("email", `demo-${randomUUID()}@example.invalid`);
  form.set("password", password);
  form.set("confirmPassword", password);
  return createWorkspace(form, true);
}

export async function login(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = parseForm(loginSchema, formData);
  if (!parsed.ok) return parsed;

  const email = parsed.data.email.toLowerCase();
  const { password } = parsed.data;
  const forwarded = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim();
  const clientKey = createHash("sha256")
    .update(forwarded || "local")
    .digest("hex")
    .slice(0, 24);
  if (isLoginBlocked(email, clientKey)) {
    return actionError("Too many attempts. Try again in 15 minutes.");
  }

  const user = getDb().select().from(users).where(eq(users.email, email)).get();
  const valid = await verifyPassword(password, user?.passwordHash ?? DUMMY_HASH);

  if (!user || !valid) {
    recordFailedLogin(email, clientKey);
    return actionError("Email or password is incorrect.");
  }

  if (user.disabledAt) {
    return actionError("This account has been disabled. Contact your workspace owner.");
  }

  clearLoginAttempts(email, clientKey);
  writeAudit(getDb(), {
    orgId: user.orgId,
    userId: user.id,
    action: "auth.login",
    entityType: "user",
    entityId: user.id,
  });
  await createSession(user.id);
  redirect("/app");
}

export async function logout(): Promise<void> {
  await destroySession();
  redirect("/");
}
