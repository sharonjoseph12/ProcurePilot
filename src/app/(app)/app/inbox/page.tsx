import type { Metadata } from "next";
import Link from "next/link";
import {
  confirmInboundAsQuote,
  dismissInboundMessage,
  markAllNotificationsRead,
  markNotificationRead,
  retryOutboundMessage,
} from "@/app/actions/integrations";
import { ActionForm } from "@/components/action-form";
import { Badge, Card, EmptyState, Field, PageHeader } from "@/components/ui";
import { getChannelStatus } from "@/lib/channels";
import { formatDateTime, paiseToRupeeInput } from "@/lib/format";
import { getLlmStatus } from "@/lib/llm";
import { getInboxData } from "@/lib/queries";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = { title: "Inbox & Notifications" };

const NOTIFICATION_LABELS = {
  approval_needed: "Approval needed",
  delay: "Delivery delay",
  discrepancy: "Discrepancy",
  inbound_message: "Inbound reply",
} as const;

type ParsedInboundQuote = {
  unitPricePaise?: number | null;
  gstRateBp?: number;
  gstIncluded?: boolean;
  transportPaise?: number;
  packagingPaise?: number;
  otherPaise?: number;
  deliveryDays?: number | null;
  paymentTerms?: string;
  moq?: number | null;
  validity?: string | null;
  specsNote?: string;
};

function safeParseQuoteJson(raw: string): ParsedInboundQuote {
  try {
    return JSON.parse(raw) as ParsedInboundQuote;
  } catch {
    return {};
  }
}

export default async function InboxPage() {
  const user = await requireUser();
  const isViewer = user.role === "viewer";
  const inbox = getInboxData(user.orgId, user.role);
  const channelStatus = getChannelStatus();
  const llmStatus = getLlmStatus();
  const unreadCount = inbox.notifications.filter((n) => !n.readAt).length;

  return (
    <div className="app-page">
      <PageHeader
        eyebrow="Operations"
        title="Inbox & Notifications"
        description="Pending approvals, delivery delays, invoice discrepancies, inbound supplier replies, and staged documents."
        actions={
          <div className="row">
            <Badge tone={llmStatus.configured ? "solid" : "outline"}>
              {llmStatus.configured ? `AI: ${llmStatus.provider}` : "Deterministic extraction"}
            </Badge>
            <Badge tone={channelStatus.whatsapp.configured ? "solid" : "outline"}>
              {channelStatus.whatsapp.configured ? "WhatsApp connected" : "WhatsApp manual"}
            </Badge>
            <Badge tone={channelStatus.email.configured ? "solid" : "outline"}>
              {channelStatus.email.configured ? "Email connected" : "Email manual"}
            </Badge>
          </div>
        }
      />

      <Card
        title="Notifications"
        actions={
          unreadCount > 0 && !isViewer ? (
            <ActionForm action={markAllNotificationsRead} submitLabel="Mark all read" inline>
              <input type="hidden" name="scope" value="all" />
            </ActionForm>
          ) : (
            <Badge tone={unreadCount > 0 ? "solid" : "outline"}>
              {unreadCount > 0 ? `${unreadCount} unread` : "All caught up"}
            </Badge>
          )
        }
      >
        {inbox.notifications.length === 0 ? (
          <EmptyState
            title="No notifications yet"
            description="Approvals, reported delivery delays, invoice discrepancies, and inbound webhooks appear here."
          />
        ) : (
          <div className="stack-sm">
            {inbox.notifications.map((notif) => (
              <div
                key={notif.id}
                className={notif.readAt ? "card-muted" : "card"}
                style={{ padding: "0.85rem 1rem" }}
              >
                <div className="spread" style={{ alignItems: "flex-start" }}>
                  <div className="stack-sm">
                    <div className="row">
                      <Badge tone={notif.readAt ? "outline" : "solid"}>
                        {NOTIFICATION_LABELS[notif.kind]}
                      </Badge>
                      {!notif.readAt ? <Badge tone="muted">Unread</Badge> : null}
                      {notif.recipientRole === "owner" ? (
                        <Badge tone="outline">Owner only</Badge>
                      ) : null}
                      <span className="meta">{formatDateTime(notif.createdAt)}</span>
                    </div>
                    <strong>{notif.title}</strong>
                    {notif.body ? <p className="hint" style={{ margin: 0 }}>{notif.body}</p> : null}
                  </div>
                  <div className="row">
                    <Link className="btn btn-ghost btn-sm" href={notif.linkUrl}>
                      Open record
                    </Link>
                    {!notif.readAt && !isViewer ? (
                      <ActionForm
                        action={markNotificationRead}
                        submitLabel="Mark read"
                        submitClassName="btn btn-ghost btn-sm"
                        inline
                      >
                        <input type="hidden" name="id" value={notif.id} />
                      </ActionForm>
                    ) : null}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card title="Inbound supplier messages">
        {inbox.inboundMessages.length === 0 ? (
          <EmptyState
            title="No inbound supplier replies"
            description="Webhook deliveries from WhatsApp or Email appear here with extracted quote drafts ready for your confirmation."
            action={
              <Link className="btn btn-ghost btn-sm" href="/app/settings">
                Configure inbound webhooks
              </Link>
            }
          />
        ) : (
          <div className="stack">
            {inbox.inboundMessages.map((msg) => {
              const draft = safeParseQuoteJson(msg.parsedJson);
              return (
                <div key={msg.id} className="card-muted stack-sm">
                  <div className="spread">
                    <div className="row">
                      <Badge tone="outline">
                        {msg.channel === "whatsapp" ? "WhatsApp" : "Email"}
                      </Badge>
                      <strong>{msg.supplierName || msg.senderAddress}</strong>
                      {msg.supplierName ? (
                        <span className="meta">({msg.senderAddress})</span>
                      ) : null}
                      <Badge
                        tone={
                          msg.status === "confirmed"
                            ? "solid"
                            : msg.status === "dismissed"
                              ? "muted"
                              : "outline"
                        }
                      >
                        {msg.status.replace("_", " ")}
                      </Badge>
                    </div>
                    <span className="meta">{formatDateTime(msg.receivedAt)}</span>
                  </div>

                  {msg.subject ? (
                    <div style={{ fontWeight: 600, fontSize: "0.88rem" }}>{msg.subject}</div>
                  ) : null}

                  <pre
                    style={{
                      whiteSpace: "pre-wrap",
                      margin: 0,
                      padding: "0.65rem",
                      background: "var(--paper)",
                      borderRadius: "8px",
                      fontSize: "0.82rem",
                      border: "1px solid var(--line)",
                    }}
                  >
                    {msg.body}
                  </pre>

                  {msg.documentFileName ? (
                    <div className="row">
                      <Badge tone="outline">Attachment: {msg.documentFileName}</Badge>
                      <Badge tone={msg.documentStatus === "extracted" ? "solid" : "muted"}>
                        {msg.documentProvider} · {msg.documentStatus}
                      </Badge>
                    </div>
                  ) : null}
                  {msg.documentWarningText ? (
                    <p className="hint" style={{ margin: 0 }}>
                      {msg.documentWarningText}
                    </p>
                  ) : null}

                  {msg.status === "pending_review" && !isViewer ? (
                    <div className="stack-sm">
                      {inbox.openRequirements.length > 0 && inbox.suppliers.length > 0 ? (
                        <details className="disclosure">
                          <summary>Review & confirm as quote</summary>
                          <ActionForm action={confirmInboundAsQuote} submitLabel="Confirm & save quote">
                            <input type="hidden" name="inboundId" value={msg.id} />
                            <input type="hidden" name="rawText" value={msg.body} />
                            <div className="field-grid">
                              <Field label="Requirement" htmlFor={`req-${msg.id}`} required>
                                <select
                                  className="select"
                                  id={`req-${msg.id}`}
                                  name="requirementId"
                                  defaultValue={inbox.openRequirements[0]?.id}
                                  required
                                >
                                  {inbox.openRequirements.map((req) => (
                                    <option key={req.id} value={req.id}>
                                      {req.productName} ({req.quantity.toLocaleString("en-IN")} {req.unit})
                                    </option>
                                  ))}
                                </select>
                              </Field>
                              <Field label="Supplier" htmlFor={`sup-${msg.id}`} required>
                                <select
                                  className="select"
                                  id={`sup-${msg.id}`}
                                  name="supplierId"
                                  defaultValue={msg.supplierId ?? inbox.suppliers[0]?.id}
                                  required
                                >
                                  {inbox.suppliers.map((sup) => (
                                    <option key={sup.id} value={sup.id}>
                                      {sup.name}
                                    </option>
                                  ))}
                                </select>
                              </Field>
                              <Field label="Unit price (Rs)" htmlFor={`unit-${msg.id}`} required>
                                <input
                                  className="input"
                                  id={`unit-${msg.id}`}
                                  name="unitPrice"
                                  inputMode="decimal"
                                  defaultValue={paiseToRupeeInput(draft.unitPricePaise)}
                                  required
                                />
                              </Field>
                              <Field label="GST (%)" htmlFor={`gst-${msg.id}`}>
                                <input
                                  className="input"
                                  id={`gst-${msg.id}`}
                                  name="gstRate"
                                  inputMode="decimal"
                                  defaultValue={
                                    draft.gstRateBp !== undefined
                                      ? (draft.gstRateBp / 100).toFixed(2).replace(/\.00$/, "")
                                      : "18"
                                  }
                                />
                              </Field>
                              <Field label="Transport (Rs)" htmlFor={`trans-${msg.id}`}>
                                <input
                                  className="input"
                                  id={`trans-${msg.id}`}
                                  name="transport"
                                  inputMode="decimal"
                                  defaultValue={paiseToRupeeInput(draft.transportPaise)}
                                />
                              </Field>
                              <Field label="Packaging (Rs)" htmlFor={`pack-${msg.id}`}>
                                <input
                                  className="input"
                                  id={`pack-${msg.id}`}
                                  name="packaging"
                                  inputMode="decimal"
                                  defaultValue={paiseToRupeeInput(draft.packagingPaise)}
                                />
                              </Field>
                              <Field label="Other charges (Rs)" htmlFor={`other-${msg.id}`}>
                                <input
                                  className="input"
                                  id={`other-${msg.id}`}
                                  name="other"
                                  inputMode="decimal"
                                  defaultValue={paiseToRupeeInput(draft.otherPaise)}
                                />
                              </Field>
                              <Field label="Delivery (days)" htmlFor={`days-${msg.id}`}>
                                <input
                                  className="input"
                                  id={`days-${msg.id}`}
                                  name="deliveryDays"
                                  inputMode="numeric"
                                  defaultValue={draft.deliveryDays ? String(draft.deliveryDays) : ""}
                                />
                              </Field>
                              <Field label="Payment terms" htmlFor={`pay-${msg.id}`}>
                                <input
                                  className="input"
                                  id={`pay-${msg.id}`}
                                  name="paymentTerms"
                                  defaultValue={draft.paymentTerms ?? ""}
                                />
                              </Field>
                              <Field label="MOQ" htmlFor={`moq-${msg.id}`}>
                                <input
                                  className="input"
                                  id={`moq-${msg.id}`}
                                  name="moq"
                                  inputMode="numeric"
                                  defaultValue={draft.moq ? String(draft.moq) : ""}
                                />
                              </Field>
                              <Field label="Valid until" htmlFor={`val-${msg.id}`}>
                                <input
                                  className="input"
                                  id={`val-${msg.id}`}
                                  name="validity"
                                  type="date"
                                  defaultValue={draft.validity ?? ""}
                                />
                              </Field>
                              <Field label="Specs note" htmlFor={`specs-${msg.id}`}>
                                <input
                                  className="input"
                                  id={`specs-${msg.id}`}
                                  name="specsNote"
                                  defaultValue={draft.specsNote ?? ""}
                                />
                              </Field>
                            </div>
                            <label className="row" style={{ fontSize: "0.85rem" }}>
                              <input
                                type="checkbox"
                                name="gstIncluded"
                                defaultChecked={Boolean(draft.gstIncluded)}
                              />
                              Quoted price is already inclusive of GST
                            </label>
                          </ActionForm>
                        </details>
                      ) : (
                        <p className="hint" style={{ margin: 0 }}>
                          Create an active requirement and supplier first to link this quote.
                        </p>
                      )}

                      <ActionForm
                        action={dismissInboundMessage}
                        submitLabel="Dismiss"
                        submitClassName="btn btn-ghost btn-sm"
                        inline
                      >
                        <input type="hidden" name="id" value={msg.id} />
                      </ActionForm>
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        )}
      </Card>

      <section className="grid-2" style={{ alignItems: "start" }}>
        <Card title="Outbound channel dispatches">
          {inbox.outboundMessages.length === 0 ? (
            <EmptyState
              title="No channel dispatches"
              description="WhatsApp and email dispatches sent from outreach or negotiation counteroffers appear here."
            />
          ) : (
            <div className="stack-sm">
              {inbox.outboundMessages.map((out) => (
                <div key={out.id} className="card-muted stack-sm">
                  <div className="spread">
                    <div className="row">
                      <Badge tone="outline">
                        {out.channel === "whatsapp" ? "WhatsApp" : "Email"}
                      </Badge>
                      <strong>{out.supplierName || out.recipient}</strong>
                    </div>
                    <Badge tone={out.status === "sent" ? "solid" : "muted"}>
                      {out.status}
                    </Badge>
                  </div>
                  <div className="meta">
                    To: {out.recipient} · {formatDateTime(out.createdAt)}
                  </div>
                  {out.errorMessage ? (
                    <p className="hint" style={{ margin: 0 }}>
                      Error: {out.errorMessage}
                    </p>
                  ) : null}
                  {out.status === "failed" && !isViewer ? (
                    <ActionForm
                      action={retryOutboundMessage}
                      submitLabel="Retry send"
                      submitClassName="btn btn-ghost btn-sm"
                      inline
                    >
                      <input type="hidden" name="id" value={out.id} />
                    </ActionForm>
                  ) : null}
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card title="Uploaded documents">
          {inbox.documents.length === 0 ? (
            <EmptyState
              title="No staged documents"
              description="PDF or image quotations and invoices uploaded on requirements or purchase orders appear here."
            />
          ) : (
            <div className="stack-sm">
              {inbox.documents.map((doc) => (
                <div key={doc.id} className="card-muted stack-sm">
                  <div className="spread">
                    <strong style={{ fontSize: "0.88rem" }}>{doc.fileName}</strong>
                    <Badge tone={doc.status === "confirmed" ? "solid" : "outline"}>
                      {doc.status.replace("_", " ")}
                    </Badge>
                  </div>
                  <div className="meta">
                    {doc.kind} · {doc.provider} · {Math.max(1, Math.round(doc.byteSize / 1024))} KB ·{" "}
                    {formatDateTime(doc.createdAt)}
                  </div>
                  <a className="link-button" href={`/api/documents/${encodeURIComponent(doc.id)}`}>
                    Download original
                  </a>
                  {doc.warningText ? (
                    <p className="hint" style={{ margin: 0 }}>
                      {doc.warningText}
                    </p>
                  ) : null}
                </div>
              ))}
            </div>
          )}
        </Card>
      </section>
    </div>
  );
}
