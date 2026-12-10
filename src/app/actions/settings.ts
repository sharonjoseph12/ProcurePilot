"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { organizations, users } from "@/lib/db/schema";
import { hashPassword, verifyPassword } from "@/lib/auth";
import {
  createSession,
  destroySession,
  requireUser,
  revokeAllUserSessions,
} from "@/lib/session";
import {
  changePasswordSchema,
  organizationSchema,
  parseForm,
} from "@/lib/validation";
import { actionError, type ActionState } from "@/lib/action-state";
import { writeAudit } from "@/lib/audit";

export async function updateOrganization(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const user = await requireUser();
  if (user.role !== "owner") {
    return actionError("Only the owner can change business settings.");
  }

  const parsed = parseForm(organizationSchema, formData);
  if (!parsed.ok) return parsed;

  const data = parsed.data;
  getDb().transaction((tx) => {
    tx.update(organizations)
      .set({
        name: data.name,
        industry: data.industry,
        city: data.city,
        state: data.state,
        gstin: data.gstin,
        approvalThresholdPaise: data.approvalThreshold ?? 0,
      })
      .where(eq(organizations.id, user.orgId))
      .run();
    writeAudit(tx, {
      orgId: user.orgId,
      userId: user.id,
      action: "organization.update",
      entityType: "organization",
      entityId: user.orgId,
      detail: { name: data.name, approvalThresholdPaise: data.approvalThreshold ?? 0 },
    });
  });

  revalidatePath("/app", "layout");
  redirect("/app/settings?saved=business");
}

export async function changePassword(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const user = await requireUser();
  const parsed = parseForm(changePasswordSchema, formData);
  if (!parsed.ok) return parsed;

  const row = getDb()
    .select({ passwordHash: users.passwordHash })
    .from(users)
    .where(eq(users.id, user.id))
    .get();
  if (!row) return actionError("Account not found.");

  const valid = await verifyPassword(parsed.data.currentPassword, row.passwordHash);
  if (!valid) {
    return actionError("Current password is incorrect.", {
      currentPassword: "Current password is incorrect.",
    });
  }

  const passwordHash = await hashPassword(parsed.data.newPassword);
  getDb().transaction((tx) => {
    tx.update(users)
      .set({ passwordHash })
      .where(eq(users.id, user.id))
      .run();
    writeAudit(tx, {
      orgId: user.orgId,
      userId: user.id,
      action: "auth.password",
      entityType: "user",
      entityId: user.id,
    });
  });

  await destroySession();
  revokeAllUserSessions(user.id);
  await createSession(user.id);
  redirect("/app/settings?saved=password");
}
