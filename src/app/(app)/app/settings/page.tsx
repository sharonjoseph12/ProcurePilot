import type { Metadata } from "next";
import Link from "next/link";
import { rotateWebhookConfig } from "@/app/actions/integrations";
import { changePassword, updateOrganization } from "@/app/actions/settings";
import {
  inviteTeamMember,
  revokeInvitation,
  revokeOtherSessions,
  setMemberDisabled,
  updateMemberRole,
  updateSsoConfig,
} from "@/app/actions/team";
import { ActionForm } from "@/components/action-form";
import { CopyButton } from "@/components/copy-button";
import { InviteMemberForm } from "@/components/invite-form";
import { Badge, Card, Fact, Field, PageHeader } from "@/components/ui";
import { getChannelStatus } from "@/lib/channels";
import { formatDateTime, paiseToRupeeInput } from "@/lib/format";
import { getLlmStatus } from "@/lib/llm";
import { getOidcEnvStatus } from "@/lib/observability";
import {
  getActiveSessionCount,
  getOrganization,
  getOrganizationIntegrations,
  getPendingInvitations,
  getSsoConfig,
  getSystemEvents,
  getTeamMembers,
} from "@/lib/queries";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string; error?: string }>;
}) {
  const user = await requireUser();
  const org = getOrganization(user.orgId);
  const integrations = getOrganizationIntegrations(user.orgId);
  const members = getTeamMembers(user.orgId);
  const pendingInvites = user.role === "owner" ? getPendingInvitations(user.orgId) : [];
  const activeSessions = getActiveSessionCount(user.id);
  const sso = getSsoConfig(user.orgId);
  const oidcEnv = getOidcEnvStatus();
  const systemEventRows = user.role === "owner" ? getSystemEvents(user.orgId, 20) : [];
  const channelStatus = getChannelStatus();
  const llmStatus = getLlmStatus();
  const query = await searchParams;

  return (
    <div className="app-page">
      <PageHeader
        eyebrow="Workspace"
        title="Settings"
        description="Business details, approval policy, and your account security."
      />

      {query.saved === "business" ? (
        <div className="form-error" role="status" style={{ borderStyle: "solid" }}>
          Business details saved.
        </div>
      ) : null}
      {query.saved === "password" ? (
        <div className="form-error" role="status" style={{ borderStyle: "solid" }}>
          Password changed. Other sessions were signed out.
        </div>
      ) : null}
      {query.error === "owner-only" ? (
        <div className="form-error" role="alert">
          Only the owner can change business settings.
        </div>
      ) : null}

      <section className="grid-2 settings-grid" style={{ alignItems: "start" }}>
        <Card title="Business details">
          {user.role === "owner" ? (
            <ActionForm action={updateOrganization} submitLabel="Save business details">
              <div className="field-grid">
                <Field label="Business name" htmlFor="name" required full>
                  <input
                    className="input"
                    id="name"
                    name="name"
                    defaultValue={org?.name ?? user.orgName}
                    required
                  />
                </Field>
                <Field label="Industry" htmlFor="industry">
                  <input
                    className="input"
                    id="industry"
                    name="industry"
                    defaultValue={org?.industry ?? ""}
                  />
                </Field>
                <Field label="City" htmlFor="city">
                  <input
                    className="input"
                    id="city"
                    name="city"
                    defaultValue={org?.city ?? ""}
                  />
                </Field>
                <Field label="State" htmlFor="state">
                  <input
                    className="input"
                    id="state"
                    name="state"
                    defaultValue={org?.state ?? ""}
                  />
                </Field>
                <Field label="GSTIN" htmlFor="gstin" hint="15 characters, if registered.">
                  <input
                    className="input"
                    id="gstin"
                    name="gstin"
                    defaultValue={org?.gstin ?? ""}
                    maxLength={15}
                  />
                </Field>
                <Field
                  label="Approval threshold"
                  htmlFor="approvalThreshold"
                  hint="Agreements whose landed total exceeds this amount require an owner to approve; buyers submit them for owner approval. Set 0 for no threshold."
                  full
                >
                  <input
                    className="input"
                    id="approvalThreshold"
                    name="approvalThreshold"
                    inputMode="decimal"
                    placeholder="0"
                    defaultValue={paiseToRupeeInput(org?.approvalThresholdPaise ?? 0)}
                  />
                </Field>
              </div>
            </ActionForm>
          ) : (
            <div className="grid-2">
              <Fact label="Business name">{org?.name ?? user.orgName}</Fact>
              <Fact label="Industry">{org?.industry || "Not set"}</Fact>
              <Fact label="Location">
                {[org?.city, org?.state].filter(Boolean).join(", ") || "Not set"}
              </Fact>
              <Fact label="GSTIN">{org?.gstin || "Not set"}</Fact>
              <p className="meta" style={{ gridColumn: "1 / -1" }}>
                Only the owner can edit business details.
              </p>
            </div>
          )}
        </Card>

        <div className="stack">
          <Card title="Your account">
            <div className="stack">
              <div className="grid-2">
                <Fact label="Name">{user.name}</Fact>
                <Fact label="Role">{user.role}</Fact>
                <Fact label="Email">{user.email}</Fact>
                <Fact label="Active sessions">{activeSessions}</Fact>
              </div>
              {activeSessions > 1 ? (
                <ActionForm
                  action={revokeOtherSessions}
                  submitLabel="Sign out other devices"
                  submitClassName="btn btn-ghost btn-sm"
                  inline
                >
                  <input type="hidden" name="scope" value="others" />
                </ActionForm>
              ) : null}
            </div>
          </Card>

          <Card title="Change password">
            <ActionForm action={changePassword} submitLabel="Change password">
              <Field label="Current password" htmlFor="currentPassword" required>
                <input
                  className="input"
                  id="currentPassword"
                  name="currentPassword"
                  type="password"
                  autoComplete="current-password"
                  required
                />
              </Field>
              <Field
                label="New password"
                htmlFor="newPassword"
                hint="At least 10 characters. All other sessions will be signed out."
                required
              >
                <input
                  className="input"
                  id="newPassword"
                  name="newPassword"
                  type="password"
                  autoComplete="new-password"
                  minLength={10}
                  required
                />
              </Field>
              <Field label="Confirm new password" htmlFor="confirmPassword" required>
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
          </Card>

          <Card title="Integrations & webhooks">
            <div className="stack-sm">
              <div className="row" style={{ flexWrap: "wrap" }}>
                <Badge tone={llmStatus.configured ? "solid" : "outline"}>
                  {llmStatus.configured
                    ? `AI: ${llmStatus.provider} (${llmStatus.model})`
                    : "AI extraction: off (deterministic PDF mode)"}
                </Badge>
                <Badge tone={channelStatus.whatsapp.configured ? "solid" : "outline"}>
                  {channelStatus.whatsapp.configured
                    ? "WhatsApp Cloud API: ready"
                    : "WhatsApp send: manual"}
                </Badge>
                <Badge tone={channelStatus.email.configured ? "solid" : "outline"}>
                  {channelStatus.email.configured
                    ? `Email (Resend): ${channelStatus.email.fromAddress}`
                    : "Email send: manual"}
                </Badge>
              </div>

              <div className="card-muted stack-sm">
                <span className="eyebrow">Inbound webhook endpoint</span>
                <code>/api/webhooks/inbound</code>
                {user.role === "owner" ? (
                  integrations?.inboundWebhookToken ? (
                    <div className="row" style={{ flexWrap: "wrap", marginTop: "0.25rem" }}>
                      <code style={{ wordBreak: "break-all" }}>
                        x-webhook-token: {integrations.inboundWebhookToken}
                      </code>
                      <CopyButton text={integrations.inboundWebhookToken} label="Copy token" />
                    </div>
                  ) : (
                    <p className="hint" style={{ margin: 0 }}>
                      No inbound webhook token generated yet. Save below with Rotate token checked.
                    </p>
                  )
                ) : (
                  <p className="hint" style={{ margin: 0 }}>
                    Webhook secret token and channel routing are managed by workspace owners.
                  </p>
                )}
              </div>

              {user.role === "owner" ? (
                <ActionForm action={rotateWebhookConfig} submitLabel="Save integration settings">
                  <Field
                    label="WhatsApp Phone Number ID"
                    htmlFor="whatsappPhoneId"
                    hint="Optional Meta Cloud API phone_number_id for multi-tenant webhook matching."
                  >
                    <input
                      className="input"
                      id="whatsappPhoneId"
                      name="whatsappPhoneId"
                      defaultValue={integrations?.whatsappPhoneId ?? ""}
                      placeholder="e.g. 123456789012345"
                    />
                  </Field>
                  <Field
                    label="Inbound forwarding email"
                    htmlFor="inboundEmail"
                    hint="Optional alias mapped to this workspace when parsing inbound email webhooks."
                  >
                    <input
                      className="input"
                      id="inboundEmail"
                      name="inboundEmail"
                      type="email"
                      defaultValue={integrations?.inboundEmail ?? ""}
                      placeholder="quotes+org@inbound.example"
                    />
                  </Field>
                  <label className="row" style={{ fontSize: "0.85rem" }}>
                    <input
                      type="checkbox"
                      name="rotateToken"
                      defaultChecked={!integrations?.inboundWebhookToken}
                    />
                    Generate or rotate inbound webhook secret token
                  </label>
                </ActionForm>
              ) : null}
            </div>
          </Card>
        </div>
      </section>

      <section className="grid-2 settings-grid" style={{ alignItems: "start" }}>
        <Card title="Team & access">
          <div className="stack">
            <div className="stack-sm">
              {members.map((member) => {
                const isSelf = member.id === user.id;
                const isDisabled = Boolean(member.disabledAt);
                return (
                  <div key={member.id} className="card-muted stack-sm">
                    <div className="spread" style={{ flexWrap: "wrap" }}>
                      <div>
                        <strong>{member.name}</strong>{" "}
                        {isSelf ? <span className="meta">(you)</span> : null}
                        <div className="meta">{member.email}</div>
                      </div>
                      <div className="row">
                        <Badge tone={member.role === "owner" ? "solid" : "outline"}>
                          {member.role}
                        </Badge>
                        {isDisabled ? <Badge tone="muted">Disabled</Badge> : null}
                      </div>
                    </div>

                    {user.role === "owner" && !isSelf ? (
                      <div className="row" style={{ flexWrap: "wrap" }}>
                        <ActionForm
                          action={updateMemberRole}
                          submitLabel="Update role"
                          submitClassName="btn btn-ghost btn-sm"
                          inline
                        >
                          <input type="hidden" name="userId" value={member.id} />
                          <select
                            className="select"
                            aria-label={`Role for ${member.name}`}
                            name="role"
                            defaultValue={member.role}
                            style={{ width: "auto" }}
                          >
                            <option value="owner">owner</option>
                            <option value="buyer">buyer</option>
                            <option value="viewer">viewer</option>
                          </select>
                        </ActionForm>
                        <ActionForm
                          action={setMemberDisabled}
                          submitLabel={isDisabled ? "Re-enable" : "Disable"}
                          submitClassName="btn btn-ghost btn-sm"
                          inline
                        >
                          <input type="hidden" name="userId" value={member.id} />
                          <input
                            type="hidden"
                            name="action"
                            value={isDisabled ? "enable" : "disable"}
                          />
                        </ActionForm>
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>

            {user.role === "owner" ? (
              <>
                <hr className="rule" />
                <div className="stack-sm">
                  <span className="eyebrow">Invite team member</span>
                  <InviteMemberForm action={inviteTeamMember} />
                </div>

                {pendingInvites.length > 0 ? (
                  <div className="stack-sm">
                    <span className="eyebrow">Pending invitations</span>
                    {pendingInvites.map((inv) => (
                      <div key={inv.id} className="card-muted spread" style={{ flexWrap: "wrap" }}>
                        <div>
                          <strong>{inv.email}</strong>{" "}
                          <Badge tone="outline">{inv.role}</Badge>
                          <div className="meta">
                            Invited by {inv.invitedByName} · expires{" "}
                            {formatDateTime(inv.expiresAt)}
                          </div>
                        </div>
                        <ActionForm
                          action={revokeInvitation}
                          submitLabel="Revoke"
                          submitClassName="btn btn-ghost btn-sm"
                          inline
                        >
                          <input type="hidden" name="id" value={inv.id} />
                        </ActionForm>
                      </div>
                    ))}
                  </div>
                ) : null}
              </>
            ) : (
              <p className="hint" style={{ margin: 0 }}>
                Team invitations and role changes are managed by workspace owners.
              </p>
            )}
          </div>
        </Card>

        <div className="stack">
          <Card title="SSO & enterprise readiness">
            <div className="stack-sm">
              <div className="row" style={{ flexWrap: "wrap" }}>
                <Badge tone={oidcEnv.configured ? "solid" : "outline"}>
                  {oidcEnv.configured
                    ? `OIDC IdP env configured`
                    : "OIDC IdP env not configured"}
                </Badge>
                <Badge tone={sso?.ssoEnabled ? "solid" : "outline"}>
                  {sso?.ssoEnabled
                    ? `Workspace domain: ${sso.ssoDomain}`
                    : "Password auth active"}
                </Badge>
              </div>
              <p className="hint" style={{ margin: 0 }}>
                Workspace owners can save enterprise domain and issuer details. Sign-in currently uses your workspace password.
              </p>
              {user.role === "owner" ? (
                <ActionForm action={updateSsoConfig} submitLabel="Save SSO metadata">
                  <Field
                    label="Verified email domain"
                    htmlFor="ssoDomain"
                    hint="e.g. acme.in"
                  >
                    <input
                      className="input"
                      id="ssoDomain"
                      name="ssoDomain"
                      defaultValue={sso?.ssoDomain ?? ""}
                      placeholder="company.in"
                    />
                  </Field>
                  <Field label="Provider protocol" htmlFor="ssoProvider">
                    <select
                      className="select"
                      id="ssoProvider"
                      name="ssoProvider"
                      defaultValue={sso?.ssoProvider ?? ""}
                    >
                      <option value="">Disabled (password only)</option>
                      <option value="oidc">OpenID Connect (OIDC)</option>
                    </select>
                  </Field>
                  <Field
                    label="OIDC Issuer URL"
                    htmlFor="ssoIssuerUrl"
                    hint="Must start with https://"
                  >
                    <input
                      className="input"
                      id="ssoIssuerUrl"
                      name="ssoIssuerUrl"
                      type="url"
                      defaultValue={sso?.ssoIssuerUrl ?? ""}
                      placeholder="https://accounts.example.com"
                    />
                  </Field>
                  <label className="row" style={{ fontSize: "0.85rem" }}>
                    <input
                      type="checkbox"
                      name="ssoEnabled"
                      defaultChecked={Boolean(sso?.ssoEnabled)}
                    />
                    Mark workspace SSO metadata ready
                  </label>
                </ActionForm>
              ) : null}
            </div>
          </Card>

          {user.role === "owner" ? (
            <Card
              title="System health & telemetry"
              actions={
                <Link className="btn btn-ghost btn-sm" href="/api/health" target="_blank">
                  Check /api/health
                </Link>
              }
            >
              <div className="stack-sm">
                <p className="hint" style={{ margin: 0 }}>
                  Backups & cutover: run <code>pnpm db:backup</code>,{" "}
                  <code>pnpm db:restore</code>, and <code>pnpm db:pg-export</code> per the deployment runbook.
                </p>
                {systemEventRows.length === 0 ? (
                  <p className="meta" style={{ margin: 0 }}>
                    No recent warning or diagnostic events recorded for this workspace.
                  </p>
                ) : (
                  <div className="stack-sm">
                    {systemEventRows.slice(0, 8).map((ev) => (
                      <div key={ev.id} className="card-muted stack-sm">
                        <div className="spread">
                          <div className="row">
                            <Badge tone={ev.level === "error" ? "solid" : "outline"}>
                              {ev.level}
                            </Badge>
                            <code style={{ fontSize: "0.78rem" }}>{ev.event}</code>
                          </div>
                          <span className="meta">{formatDateTime(ev.createdAt)}</span>
                        </div>
                        <div className="meta">
                          {ev.message}
                          {ev.durationMs !== null ? ` (${ev.durationMs}ms)` : ""}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </Card>
          ) : null}
        </div>
      </section>
    </div>
  );
}
