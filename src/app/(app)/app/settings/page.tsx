import { gmailSession } from "@/lib/gmail";
import { GmailSearch } from "@/components/gmail-search";
import { PrivacyPanel } from "@/components/privacy-panel";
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
import { Badge, Card, Fact, Field, PageHeader, ViewLinks } from "@/components/ui";
import { getChannelStatus, inboundEndpoint } from "@/lib/channels";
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
  searchParams: Promise<{ view?: string; gmail?: string; saved?: string; error?: string }>;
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
  const channelStatus = getChannelStatus(user.orgId);
  const llmStatus = getLlmStatus();
  const query = await searchParams;
  const viaCrm = channelStatus.whatsapp.provider === "WaCRM";
  const whatsappInbound = viaCrm
    ? Boolean(process.env.WACRM_WEBHOOK_SECRET?.trim() && process.env.WACRM_ACCOUNT_ID?.trim())
    : Boolean(integrations?.whatsappPhoneId && integrations.whatsappPhoneId === channelStatus.whatsapp.phoneNumberId && channelStatus.whatsapp.verifyTokenConfigured
        && channelStatus.whatsapp.appSecretConfigured);
  const emailInbound = Boolean(integrations?.inboundEmail && process.env.RESEND_API_KEY?.trim()
    && process.env.RESEND_WEBHOOK_SECRET?.trim() && process.env.RESEND_INBOUND_ORG_ID?.trim() === user.orgId);
  const endpoint = inboundEndpoint();
  const missing = (names: string[]) => names.filter(key => !process.env[key]?.trim());
  const waMissing = viaCrm
    ? missing(["WACRM_ACCOUNT_ID", "WACRM_WEBHOOK_SECRET"])
    : [...missing(["WHATSAPP_ACCESS_TOKEN", "WHATSAPP_PHONE_NUMBER_ID", "WHATSAPP_VERIFY_TOKEN", "WHATSAPP_APP_SECRET"]),
        ...(process.env.WHATSAPP_ORG_ID?.trim() !== user.orgId ? ["WHATSAPP_ORG_ID"] : [])];
  const emailMissing = [...missing(["RESEND_API_KEY", "EMAIL_FROM", "RESEND_WEBHOOK_SECRET"]),
    ...(process.env.RESEND_INBOUND_ORG_ID?.trim() !== user.orgId ? ["RESEND_INBOUND_ORG_ID"] : [])];

  const views = [
    { key: "business", label: "Business" },
    { key: "account", label: "My account" },
    { key: "team", label: "Team" },
    { key: "integrations", label: "Integrations" },
    { key: "privacy", label: "AI & privacy" },
    { key: "system", label: "SSO & system" },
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
          {user.role !== "viewer" && <Card title="Gmail" description="Read-only access to your mailbox. ProcurePilot cannot send, edit or delete your mail.">
            {query.gmail && query.gmail !== "connected" && <p role="alert" className="form-error">
              {query.gmail === "declined" ? "Google access declined." : query.gmail === "expired"
                ? "Sign-in expired. Start again in this browser." : "Connection failed. Check the Gmail API and read-only permission, then try again."}
            </p>}
            {gmail?.connected ? <div className="stack-sm">
              <Link className="link" href="/app/inbox?view=agent">Open AI Mail Agent →</Link>
              <GmailSearch email={gmail.connected.email} localAI={process.env.LOCAL_AI === "true"} />
            </div> : gmail ? <div className="stack-sm">
              <p>Search for supplier messages and choose which ones to share with your workspace. Access lasts up to one hour.</p>
              <div><a className="btn" href="/api/auth/gmail/start">Connect Gmail</a></div>
            </div> : <p className="meta">Configure the Google OAuth client and redirect URI on this server to connect Gmail.</p>}
          </Card>}
          <Card title="Connect supplier messaging">
            <div className="stack-sm">
              <p>Open WhatsApp and email drafts from Supplier outreach. Send in your own app and record replies manually.</p>
              {!endpoint && <p className="meta">Automatic replies need a public HTTPS address. Set APP_BASE_URL to the deployed origin before registering webhooks.</p>}
              {user.role === "owner" && <div className="row">
                <a className="btn btn-ghost btn-sm" href="https://developers.facebook.com/apps/" target="_blank" rel="noreferrer">Meta developer dashboard ↗</a>
                <a className="btn btn-ghost btn-sm" href="https://resend.com/api-keys" target="_blank" rel="noreferrer">Resend API keys ↗</a>
              </div>}
              <p className="meta">Store credentials on the server. Test incoming messages from your own account before contacting suppliers.</p>
            </div>
          </Card>
          <Card title="Messaging channels" actions={<Link className="link" href="/app/inbox?view=messages">Supplier replies</Link>}>
            <div className="stack">
              <details className="disclosure">
                <summary>WhatsApp · {viaCrm ? "WaCRM" : "Meta Cloud API"}</summary>
                <div className="stack-sm">
                  <p>Sending · {channelStatus.whatsapp.configured ? "Configured" : "Manual"}</p>
                  <p>Incoming messages · {endpoint && whatsappInbound ? "Credentials configured" : "Setup required"}</p>
                  {user.role === "owner" && waMissing.length > 0 && (
                    <p className="meta" style={{ overflowWrap: "anywhere" }}>Server settings needed for sending and receiving · {waMissing.join(", ")}</p>
                  )}
                  <p className="meta">
                    Connect a WhatsApp Business number to Meta directly or through a self-hosted WaCRM account.
                    Subscribe to incoming messages using the endpoint below. WaCRM uses Meta’s messaging rates.
                  </p>
                  <p className="meta">
                    For WaCRM, set WACRM_BASE_URL, WACRM_API_KEY, WACRM_ACCOUNT_ID and WACRM_ORG_ID on the server.
                    Subscribe to message.received and store the signing secret as WACRM_WEBHOOK_SECRET.
                  </p>
                  <p className="meta">
                    For direct Meta delivery, save the phone number ID below and configure the server’s WhatsApp access token,
                    phone number ID, verification token and app secret.
                  </p>
                </div>
              </details>
              <details className="disclosure">
                <summary>Email · Resend</summary>
                <div className="stack-sm">
                  <p>Sending · {channelStatus.email.configured ? channelStatus.email.fromAddress : "Manual"}</p>
                  <p>Incoming messages · {endpoint && emailInbound ? integrations?.inboundEmail : "Setup required"}</p>
                  {user.role === "owner" && emailMissing.length > 0 && (
                    <p className="meta" style={{ overflowWrap: "anywhere" }}>Server settings needed for sending and receiving · {emailMissing.join(", ")}</p>
                  )}
                  <p className="meta">
                    Enable receiving in Resend and save the receiving address below. Subscribe to email.received
                    using the endpoint below. Configure RESEND_API_KEY, RESEND_WEBHOOK_SECRET and RESEND_INBOUND_ORG_ID
                    on the server. Set EMAIL_FROM to a verified sender for outgoing mail.
                  </p>
                  <p className="meta">Supplier emails use this receiving address for replies. Review plain text in Inbox and open the original in Resend for attachments.</p>
                </div>
              </details>
              <details className="disclosure">
                <summary>Quote extraction and negotiation</summary>
                <p>{process.env.LOCAL_AI === "true" ? "Local AI · Qwen2.5 1.5B for counteroffers. Rule-based extraction. Cloud AI disabled." : llmStatus.configured ? `${llmStatus.provider} · ${llmStatus.model}` : "Rule-based extraction and drafting"}</p>
                <p className="meta">Review incoming prices and confirm the supplier and requirement. Open the quote to negotiate. Historical prices and supplier responses inform suggested terms. You choose when to send or approve.</p>
              </details>
            </div>
          </Card>

          <Card title="Incoming message routing">
            <div className="stack">
              {endpoint ? <div className="spread">
                <code>{endpoint}</code>
                <CopyButton text={endpoint} label="Copy endpoint" />
              </div> : <p className="meta">Webhook URL unavailable until a public HTTPS origin is configured.</p>}
              {user.role === "owner" ? (
                <div className="spread">
                  <span className="meta">Workspace ID · {user.orgId}</span>
                  <CopyButton text={user.orgId} label="Copy ID" />
                </div>
              ) : <p className="meta">Your workspace owner manages these connections.</p>}
              {user.role === "owner" && integrations?.inboundWebhookToken ? (
                <details className="disclosure">
                  <summary>Custom forwarding token</summary>
                  <p className="meta">Send this token in the x-webhook-token header for your custom relay.</p>
                  <CopyButton text={integrations.inboundWebhookToken} label="Copy token" />
                </details>
              ) : null}

              {user.role === "owner" ? (
                <ActionForm action={rotateWebhookConfig} submitLabel="Save integration settings">
                  <Field
                    label="WhatsApp Phone Number ID"
                    htmlFor="whatsappPhoneId"
                    hint="For direct Meta webhooks only."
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
                    label="Receiving email address"
                    htmlFor="inboundEmail"
                    hint="Use the address connected to Resend receiving."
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
                      defaultChecked={false}
                    />
                    Generate or rotate a custom forwarding token
                  </label>
                </ActionForm>
              ) : null}
            </div>
          </Card>
        </div>
      ) : null}

      {selected === "system" ? (
        <div className="stack settings-content">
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
      ) : null}
    </div>
  );
}
