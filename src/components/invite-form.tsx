"use client";

import { useActionState, useState } from "react";
import { SubmitButton } from "@/components/action-form";
import { CopyButton } from "@/components/copy-button";
import { Badge, Field } from "@/components/ui";
import type { InviteActionState } from "@/app/actions/team";

const INITIAL: InviteActionState = { ok: true };

export function InviteMemberForm({
  action,
}: {
  action: (previous: InviteActionState, formData: FormData) => Promise<InviteActionState>;
}) {
  const [state, formAction] = useActionState(action, INITIAL);
  const [email, setEmail] = useState("");
  const fieldErrors = state.ok ? {} : state.fieldErrors;

  const fullInviteUrl =
    state.ok && state.inviteUrl
      ? typeof window !== "undefined"
        ? `${window.location.origin}${state.inviteUrl}`
        : state.inviteUrl
      : "";

  return (
    <div className="stack-sm">
      <form action={formAction} className="stack-sm">
        <div className="field-grid">
          <Field
            label="Work email"
            htmlFor="inviteEmail"
            hint={fieldErrors.email}
            required
          >
            <input
              className="input"
              id="inviteEmail"
              name="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="buyer@company.in"
              required
            />
          </Field>
          <Field label="Role" htmlFor="inviteRole" required>
            <select className="select" id="inviteRole" name="role" defaultValue="buyer">
              <option value="buyer">Buyer (create & negotiate)</option>
              <option value="viewer">Viewer (read-only access)</option>
              <option value="owner">Owner (full admin & approvals)</option>
            </select>
          </Field>
        </div>

        {!state.ok && state.error ? (
          <div className="form-error" role="alert">
            {state.error}
          </div>
        ) : null}

        <div className="form-actions">
          <SubmitButton label="Create invitation link" />
        </div>
      </form>

      {state.ok && state.inviteUrl ? (
        <div className="card-muted stack-sm" role="status">
          <div className="spread" style={{ flexWrap: "wrap" }}>
            <strong>Invitation ready for {state.inviteEmail}</strong>
            <Badge tone={state.emailed ? "solid" : "outline"}>
              {state.emailed ? "Emailed + link ready" : "Share link manually"}
            </Badge>
          </div>
          <div className="row" style={{ flexWrap: "wrap" }}>
            <code style={{ wordBreak: "break-all" }}>{state.inviteUrl}</code>
            <CopyButton text={fullInviteUrl || state.inviteUrl} label="Copy invite link" />
          </div>
          <p className="hint" style={{ margin: 0 }}>
            Link expires in 7 days and can be accepted once. Copy now; only the hash is stored on the server.
          </p>
        </div>
      ) : null}
    </div>
  );
}
