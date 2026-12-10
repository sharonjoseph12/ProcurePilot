import type { Metadata } from "next";
import Link from "next/link";
import { acceptInvitation } from "@/app/actions/team";
import { ActionForm } from "@/components/action-form";
import { Badge, Field } from "@/components/ui";
import { hashSessionToken } from "@/lib/auth";
import { getInvitationByTokenHash } from "@/lib/queries";

export const metadata: Metadata = { title: "Accept invitation" };

export default async function InvitePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const tokenHash = hashSessionToken(token);
  const invite = getInvitationByTokenHash(tokenHash);
  const now = new Date().toISOString();

  if (!invite || invite.revokedAt || invite.acceptedAt || invite.expiresAt <= now) {
    return (
      <>
        <div className="stack-sm">
          <p className="eyebrow">Workspace invitation</p>
          <h1 style={{ fontSize: "1.9rem" }}>Invitation unavailable</h1>
          <p className="meta">
            This invitation link is invalid, expired, revoked, or has already been accepted.
            Ask your workspace owner to send a fresh invite.
          </p>
        </div>
        <div className="card">
          <Link className="btn" href="/login">
            Go to sign in
          </Link>
        </div>
      </>
    );
  }

  return (
    <>
      <div className="stack-sm">
        <p className="eyebrow">Workspace invitation</p>
        <h1 style={{ fontSize: "1.9rem" }}>Join {invite.orgName}</h1>
        <p className="meta">
          Invited as <strong>{invite.email}</strong>
        </p>
        <div className="row">
          <Badge tone="outline">Role: {invite.role}</Badge>
        </div>
      </div>

      <div className="card">
        <ActionForm action={acceptInvitation} submitLabel="Create account & join">
          <input type="hidden" name="token" value={token} />
          <Field label="Your full name" htmlFor="name" required>
            <input
              className="input"
              id="name"
              name="name"
              autoComplete="name"
              placeholder="Priya Nair"
              required
            />
          </Field>
          <Field
            label="Password"
            htmlFor="password"
            hint="At least 10 characters."
            required
          >
            <input
              className="input"
              id="password"
              name="password"
              type="password"
              autoComplete="new-password"
              minLength={10}
              required
            />
          </Field>
          <Field label="Confirm password" htmlFor="confirmPassword" required>
            <input
              className="input"
              id="confirmPassword"
              name="confirmPassword"
              type="password"
              autoComplete="new-password"
              minLength={10}
              required
            />
          </Field>
        </ActionForm>
      </div>

      <p className="meta">
        Already have an account?{" "}
        <Link className="link" href="/login">
          Sign in
        </Link>
      </p>
    </>
  );
}
