import { gmailSession } from "@/lib/gmail";
import { webhookStats, whatsappConfig } from "@/lib/whatsapp";
import { disconnectGmail } from "@/app/actions/gmail";
import { PrivacyPanel } from "@/components/privacy-panel";
import type { Metadata } from "next";
import Link from "next/link";
import { changePassword, updateOrganization } from "@/app/actions/settings";
import {
  inviteTeamMember,
  revokeInvitation,
  revokeOtherSessions,
  setMemberDisabled,
  updateMemberRole,
} from "@/app/actions/team";
import { ActionForm } from "@/components/action-form";
import { InviteMemberForm } from "@/components/invite-form";
import { Badge, Card, Fact, Field, PageHeader, ViewLinks } from "@/components/ui";
import { formatDateTime, paiseToRupeeInput } from "@/lib/format";
import {
  getActiveSessionCount,
  getOrganization,
  getPendingInvitations,
  getTeamMembers,
} from "@/lib/queries";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string; gmail?: string; saved?: string; error?: string }>;
}) {
  const user = await requireUser();
  const org = getOrganization(user.orgId);
  const members = getTeamMembers(user.orgId);
  const pendingInvites = user.role === "owner" ? getPendingInvitations(user.orgId) : [];
  const activeSessions = getActiveSessionCount(user.id);
  const query = await searchParams;
  const views = [
    { key: "business", label: "Business" },
    { key: "account", label: "My account" },
    { key: "team", label: "Team" },
    { key: "integrations", label: "Integrations" },
    { key: "privacy", label: "AI & privacy" },
  ];
  const gmail = query.view === "integrations" ? await gmailSession() : null;
  const requested = query.saved === "password" ? "account" : query.view;
  const selected = views.find((view) => view.key === requested)?.key ?? "business";

  return (
    <div className="app-page settings-grid">
      <PageHeader title="Settings" />
      <ViewLinks label="Settings" path="/app/settings" views={views} selected={selected} />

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

      {selected === "privacy" && <PrivacyPanel canDraft={user.role !== "viewer"} />}
      {selected === "business" ? (
        <div className="stack settings-content">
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
                  <input type="hidden" name="gstin" value={org?.gstin ?? ""} />
                  <Field
                    label="Approval threshold"
                    htmlFor="approvalThreshold"
                    hint="Orders at or above this total require owner approval. Set 0 for no threshold."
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
                <p className="meta" style={{ gridColumn: "1 / -1" }}>
                  Only the owner can edit business details.
                </p>
              </div>
            )}
          </Card>
        </div>
      ) : null}

      {selected === "account" ? (
        <div className="stack settings-content">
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
        </div>
      ) : null}

      {selected === "team" ? (
        <div className="stack settings-content">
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
        </div>
      ) : null}

      {selected === "integrations" ? (
        <div className="stack settings-content">
          {user.role !== "viewer" && <Card title="Gmail" description="Read and send supplier email. Each request allows up to two counters and a payment question after approval.">
            {query.gmail && query.gmail !== "connected" && <p role="alert" className="form-error">
              {query.gmail === "declined" ? "Google access declined." : query.gmail === "expired"
                ? "Sign-in expired. Start again in this browser." : "Connection failed. Check the Gmail API and read and send permissions, then try again."}
            </p>}
            {gmail?.connected ? <div className="stack-sm">
              <Link className="link" href="/app/inbox">Open Inbox →</Link>
              <p>{gmail.connected.email} · Connected for this session</p>
              <form action={disconnectGmail}><button className="link-button">Disconnect Gmail</button></form>
            </div> : gmail ? <div className="stack-sm">
              <p>Replies in purchase threads appear in your workspace. Keep the app open. Access lasts up to one hour.</p>
              <div><a className="btn" href="/api/auth/gmail/start">Connect Gmail</a></div>
            </div> : <p className="meta">Configure the Google OAuth client and redirect URI on this server to connect Gmail.</p>}
          </Card>}
          {user.role !== "viewer" && <WhatsAppCard />}
        </div>
      ) : null}
    </div>
  );
}

function WhatsAppCard() {
  const config = whatsappConfig();
  const ago = (t: number) => t ? formatDateTime(new Date(t).toISOString()) : "Not yet";
  const steps: [boolean, string][] = [
    [!!config, "Meta keys in .env.local: WHATSAPP_ACCESS_TOKEN, WHATSAPP_PHONE_NUMBER_ID, WHATSAPP_APP_SECRET, WHATSAPP_VERIFY_TOKEN"],
    [webhookStats.verifiedAt > 0, "Webhook verified by Meta (callback URL: your cloudflared URL + /api/webhooks/whatsapp, field: messages)"],
    [webhookStats.lastEventAt > 0, "A message received from WhatsApp since the server started"],
  ];
  return <Card title="WhatsApp" description="The agent negotiates over WhatsApp in real time: Meta pushes each supplier reply to this app the moment it's sent.">
    <div className="stack-sm">
      <ul className="stack-sm" style={{ listStyle: "none", padding: 0, margin: 0 }}>
        {steps.map(([done, label]) => <li key={label} className="row" style={{ alignItems: "flex-start", flexWrap: "nowrap" }}>
          <span aria-hidden>{done ? "✓" : "○"}</span><span className={done ? undefined : "meta"}>{label}</span></li>)}
      </ul>
      <p className="meta">Webhook verified: {ago(webhookStats.verifiedAt)} · Last WhatsApp event: {ago(webhookStats.lastEventAt)}</p>
      <details className="disclosure"><summary>Before a demo</summary>
        <ol className="stack-sm">
          <li>Run <code>cloudflared tunnel --url http://localhost:3000</code> and paste the new URL + <code>/api/webhooks/whatsapp</code> into Meta → WhatsApp → Configuration.</li>
          <li>Regenerate the temporary access token if it is older than 24 hours.</li>
          <li>From the supplier phone, send “hi” to your test number so the 24-hour window is open.</li>
        </ol>
      </details>
    </div>
  </Card>;
}
