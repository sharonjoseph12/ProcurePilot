"use server";

import { randomBytes, randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, count, eq, gt, isNull } from "drizzle-orm";
import { actionError, IDLE, type ActionState } from "@/lib/action-state";
import { writeAudit } from "@/lib/audit";
import { hashPassword, hashSessionToken } from "@/lib/auth";
import { getChannelStatus, sendChannelDispatch } from "@/lib/channels";
import { getDb } from "@/lib/db";
import { invitations, organizations, sessions, users } from "@/lib/db/schema";
import { logSystemEvent } from "@/lib/observability";
import { consumeRateLimit } from "@/lib/rate-limit";
import {
  createSession,
  getActiveSessionTokenHash,
  requireOwner,
  requireUser,
  revokeOtherUserSessions,
} from "@/lib/session";
import {
  acceptInviteSchema,
  inviteMemberSchema,
  notificationReadSchema,
  parseForm,
  ssoConfigSchema,
  toggleMemberStatusSchema,
  updateMemberRoleSchema,
} from "@/lib/validation";

const INVITE_TTL_DAYS = 7;

export type InviteActionState =
  | {
      ok: true;
      inviteUrl?: string;
      inviteEmail?: string;
      emailed?: boolean;
    }
  | { ok: false; error: string; fieldErrors: Record<string, string> };

export async function inviteTeamMember(
  _previous: InviteActionState,
  formData: FormData,
): Promise<InviteActionState> {
  const user = await requireOwner();
  const parsed = parseForm(inviteMemberSchema, formData);
  if (!parsed.ok) return parsed;

  const { email, role } = parsed.data;
  const db = getDb();
  const now = new Date().toISOString();

  const existingUser = db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, email))
    .get();
  if (existingUser) {
    return actionError("An account with this email already exists.", {
      email: "Email is already registered.",
    });
  }

  const existingInvite = db
    .select({ id: invitations.id })
    .from(invitations)
    .where(
      and(
        eq(invitations.orgId, user.orgId),
        eq(invitations.email, email),
        isNull(invitations.acceptedAt),
        isNull(invitations.revokedAt),
        gt(invitations.expiresAt, now),
      ),
    )
    .get();
  if (existingInvite) {
    return actionError("An active invitation already exists for this email.");
  }

  const rawToken = randomBytes(24).toString("base64url");
  const tokenHash = hashSessionToken(rawToken);
  const expiresAt = new Date(
    Date.now() + INVITE_TTL_DAYS * 24 * 60 * 60 * 1000,
  ).toISOString();
  const inviteId = randomUUID();

  db.transaction((tx) => {
    tx.insert(invitations)
      .values({
        id: inviteId,
        orgId: user.orgId,
        email,
        role,
        tokenHash,
        invitedBy: user.id,
        expiresAt,
        createdAt: now,
      })
      .run();

    writeAudit(tx, {
      orgId: user.orgId,
      userId: user.id,
      action: "team.invite",
      entityType: "invitation",
      entityId: inviteId,
      detail: { email, role },
    });
  });

  const inviteUrl = `/invite/${rawToken}`;
  let emailed = false;
  const channels = getChannelStatus(user.orgId);
  const appBase = process.env.APP_BASE_URL?.trim();
  if (channels.email.configured && appBase) {
    const fullLink = `${appBase.replace(/\/$/, "")}${inviteUrl}`;
    const res = await sendChannelDispatch({
      orgId: user.orgId,
      channel: "email",
      recipient: email,
      subject: `You are invited to ${user.orgName} on ProcurePilot`,
      body: `${user.name} invited you to join ${user.orgName} as ${role}.\n\nAccept your invitation: ${fullLink}\n\nThis link expires in ${INVITE_TTL_DAYS} days.`,
    });
    emailed = res.ok;
  }

  logSystemEvent({
    orgId: user.orgId,
    level: "info",
    event: "team.invite_created",
    entityType: "invitation",
    entityId: inviteId,
    message: `Created ${role} invitation`,
  });

  revalidatePath("/app/settings");
  return { ok: true, inviteUrl, inviteEmail: email, emailed };
}

export async function revokeInvitation(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const user = await requireOwner();
  const parsed = parseForm(notificationReadSchema, formData);
  if (!parsed.ok) return parsed;

  const db = getDb();
  const invite = db
    .select()
    .from(invitations)
    .where(and(eq(invitations.orgId, user.orgId), eq(invitations.id, parsed.data.id)))
    .get();
  if (!invite) return actionError("Invitation not found.");
  if (invite.acceptedAt) return actionError("Cannot revoke an already-accepted invitation.");

  const now = new Date().toISOString();
  db.transaction((tx) => {
    tx.update(invitations)
      .set({ revokedAt: now })
      .where(and(eq(invitations.orgId, user.orgId), eq(invitations.id, invite.id)))
      .run();
    writeAudit(tx, {
      orgId: user.orgId,
      userId: user.id,
      action: "team.invite_revoke",
      entityType: "invitation",
      entityId: invite.id,
      detail: { email: invite.email },
    });
  });

  revalidatePath("/app/settings");
  return IDLE;
}

export async function updateMemberRole(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const user = await requireOwner();
  const parsed = parseForm(updateMemberRoleSchema, formData);
  if (!parsed.ok) return parsed;

  const { userId, role } = parsed.data;
  if (userId === user.id) {
    return actionError("Change another owner's role first; you cannot demote yourself.");
  }

  const db = getDb();
  const target = db
    .select()
    .from(users)
    .where(and(eq(users.orgId, user.orgId), eq(users.id, userId)))
    .get();
  if (!target) return actionError("Member not found.");

  if (target.role === "owner" && role !== "owner" && !target.disabledAt) {
    const activeOwners =
      db
        .select({ value: count() })
        .from(users)
        .where(
          and(
            eq(users.orgId, user.orgId),
            eq(users.role, "owner"),
            isNull(users.disabledAt),
          ),
        )
        .get()?.value ?? 0;
    if (activeOwners <= 1) {
      return actionError("At least one active owner is required in the workspace.");
    }
  }

  db.transaction((tx) => {
    tx.update(users)
      .set({ role })
      .where(and(eq(users.orgId, user.orgId), eq(users.id, target.id)))
      .run();
    writeAudit(tx, {
      orgId: user.orgId,
      userId: user.id,
      action: "team.role_update",
      entityType: "user",
      entityId: target.id,
      detail: { from: target.role, to: role },
    });
  });

  revalidatePath("/app/settings");
  return IDLE;
}

export async function setMemberDisabled(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const user = await requireOwner();
  const parsed = parseForm(toggleMemberStatusSchema, formData);
  if (!parsed.ok) return parsed;

  const { userId, action } = parsed.data;
  if (userId === user.id) {
    return actionError("You cannot disable your own active owner account.");
  }

  const db = getDb();
  const target = db
    .select()
    .from(users)
    .where(and(eq(users.orgId, user.orgId), eq(users.id, userId)))
    .get();
  if (!target) return actionError("Member not found.");

  if (action === "disable" && target.role === "owner" && !target.disabledAt) {
    const activeOwners =
      db
        .select({ value: count() })
        .from(users)
        .where(
          and(
            eq(users.orgId, user.orgId),
            eq(users.role, "owner"),
            isNull(users.disabledAt),
          ),
        )
        .get()?.value ?? 0;
    if (activeOwners <= 1) {
      return actionError("At least one active owner is required in the workspace.");
    }
  }

  const now = new Date().toISOString();
  const nextDisabledAt = action === "disable" ? now : null;

  db.transaction((tx) => {
    tx.update(users)
      .set({ disabledAt: nextDisabledAt })
      .where(and(eq(users.orgId, user.orgId), eq(users.id, target.id)))
      .run();

    if (action === "disable") {
      tx.delete(sessions).where(eq(sessions.userId, target.id)).run();
    }

    writeAudit(tx, {
      orgId: user.orgId,
      userId: user.id,
      action: action === "disable" ? "team.disable" : "team.enable",
      entityType: "user",
      entityId: target.id,
      detail: { email: target.email },
    });
  });

  logSystemEvent({
    orgId: user.orgId,
    level: action === "disable" ? "warn" : "info",
    event: action === "disable" ? "team.member_disabled" : "team.member_enabled",
    entityType: "user",
    entityId: target.id,
    message: `Member ${action}d by owner`,
  });

  revalidatePath("/app/settings");
  return IDLE;
}

export async function acceptInvitation(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = parseForm(acceptInviteSchema, formData);
  if (!parsed.ok) return parsed;

  const { token, name, password } = parsed.data;
  const tokenHash = hashSessionToken(token);

  const rl = consumeRateLimit({
    key: `invite_accept:${tokenHash.slice(0, 16)}`,
    limit: 15,
    windowMs: 15 * 60 * 1000,
  });
  if (!rl.allowed) {
    return actionError(
      `Too many invitation attempts. Retry in ${rl.retryAfterSec} seconds.`,
    );
  }

  const db = getDb();
  const invite = db
    .select()
    .from(invitations)
    .where(eq(invitations.tokenHash, tokenHash))
    .get();
  if (!invite || invite.revokedAt || invite.acceptedAt) {
    return actionError("This invitation is invalid, revoked, or already used.");
  }

  const now = new Date().toISOString();
  if (invite.expiresAt <= now) {
    return actionError("This invitation has expired. Ask an owner for a new link.");
  }

  if (db.select({ id: users.id }).from(users).where(eq(users.email, invite.email)).get()) {
    return actionError("An account with this email already exists. Sign in instead.");
  }

  const passwordHash = await hashPassword(password);
  const userId = randomUUID();

  try {
    db.transaction((tx) => {
      // Re-check inside the transaction so a concurrent accept/revoke cannot slip through.
      const fresh = tx
        .select()
        .from(invitations)
        .where(
          and(
            eq(invitations.id, invite.id),
            isNull(invitations.acceptedAt),
            isNull(invitations.revokedAt),
          ),
        )
        .get();
      if (!fresh || fresh.expiresAt <= now) {
        throw new Error("invite_unavailable");
      }

      tx.insert(users)
        .values({
          id: userId,
          orgId: fresh.orgId,
          name,
          email: fresh.email,
          passwordHash,
          role: fresh.role,
          createdAt: now,
        })
        .run();

      const accepted = tx
        .update(invitations)
        .set({ acceptedAt: now })
        .where(
          and(
            eq(invitations.id, invite.id),
            isNull(invitations.acceptedAt),
            isNull(invitations.revokedAt),
          ),
        )
        .run();
      if (accepted.changes !== 1) {
        throw new Error("invite_unavailable");
      }

      writeAudit(tx, {
        orgId: fresh.orgId,
        userId,
        action: "team.invite_accept",
        entityType: "user",
        entityId: userId,
        detail: { email: fresh.email, role: fresh.role, invitationId: invite.id },
      });
    });
  } catch {
    return actionError("This invitation is invalid, revoked, or already used.");
  }

  await createSession(userId);
  redirect("/app");
}

export async function revokeOtherSessions(): Promise<ActionState> {
  const user = await requireUser();
  const activeHash = await getActiveSessionTokenHash();
  if (!activeHash) return actionError("No active session found.");

  const revokedCount = revokeOtherUserSessions(user.id, activeHash);
  writeAudit(getDb(), {
    orgId: user.orgId,
    userId: user.id,
    action: "auth.revoke_sessions",
    entityType: "user",
    entityId: user.id,
    detail: { revokedCount },
  });

  revalidatePath("/app/settings");
  return IDLE;
}

export async function updateSsoConfig(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const user = await requireOwner();
  const parsed = parseForm(ssoConfigSchema, formData);
  if (!parsed.ok) return parsed;

  const { ssoDomain, ssoProvider, ssoIssuerUrl, ssoEnabled } = parsed.data;
  getDb().transaction((tx) => {
    tx.update(organizations)
      .set({
        ssoDomain,
        ssoProvider,
        ssoIssuerUrl,
        ssoEnabled,
      })
      .where(eq(organizations.id, user.orgId))
      .run();

    writeAudit(tx, {
      orgId: user.orgId,
      userId: user.id,
      action: "organization.sso_update",
      entityType: "organization",
      entityId: user.orgId,
      detail: { ssoDomain, ssoProvider, ssoEnabled },
    });
  });

  revalidatePath("/app/settings");
  return IDLE;
}
