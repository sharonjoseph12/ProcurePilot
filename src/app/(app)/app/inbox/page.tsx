import { gmailSession } from "@/lib/gmail";
import { GmailSearch } from "@/components/gmail-search";
import { draftLocalQuestion } from "@/app/actions/negotiations";
import { SupplierConversations } from "@/components/supplier-conversations";
import { HistoryImport } from "@/components/history-import";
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
import { Badge, Card, EmptyState, Field, PageHeader, ViewLinks } from "@/components/ui";
import { formatINR, formatDateTime, paiseToRupeeInput } from "@/lib/format";
import { getInboxData, getNegotiations, recentPriceImports } from "@/lib/queries";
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

export default async function InboxPage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string; requirement?: string; reply?: string }>;
}) {
  const user = await requireUser();
  const isViewer = user.role === "viewer";
  const { view, requirement, reply } = await searchParams;
  const focused = view === "messages" && typeof reply === "string" ? reply : undefined;
  const inbox = getInboxData(user.orgId, user.role, focused);
  const targets = view === "messages" && !isViewer ? getNegotiations(user.orgId).filter(item =>
    item.status === "active" && !["approved", "closed", "cancelled"].includes(item.requirementStatus)) : [];
  const unreadCount = inbox.notifications.filter((n) => !n.readAt).length;

  const pending = inbox.inboundMessages.filter((message) => message.status === "pending_review").length;
  const views = [
    { key: "alerts", label: "Notifications", count: unreadCount || undefined },
    ...(!isViewer ? [{ key: "agent", label: "AI Mail Agent" }] : []),
    { key: "conversations", label: "Conversations" },
    { key: "messages", label: "Supplier replies", count: focused ? undefined : pending || undefined },
    { key: "sent", label: "Outgoing" },
    { key: "documents", label: "Documents" },
    ...(!isViewer ? [{ key: "import", label: "Import" }] : []),
  ];

  const selected = views.find((item) => item.key === view)?.key ?? "alerts";

  const gmail = selected === "agent" ? await gmailSession() : null;
  const imported = selected === "import" && !isViewer ? recentPriceImports(user.orgId) : [];
  return (
    <div className="app-page inbox-page">
      <PageHeader
        title="Inbox"
        actions={user.role === "owner" ? (
          <Link className="btn btn-ghost btn-sm" href="/app/settings?view=integrations">Channel settings</Link>
        ) : undefined}
      />
      <ViewLinks label="Inbox" path="/app/inbox" views={views} selected={selected} />

      {selected === "agent" && <Card title="AI Mail Agent" description="Compare supplier offers privately. Only an explicit import shares a message with your workspace.">
        <GmailSearch email={gmail?.connected?.email} configured={!!gmail} localAI={process.env.LOCAL_AI === "true"} />
      </Card>}
      {selected === "import" && !isViewer && <div className="stack">
        <HistoryImport />
        {!!imported.length && <details className="disclosure">
          <summary>Recent price imports · Latest {imported.length}</summary>
          <div className="table-wrap import-preview">
            <table className="table">
              <thead><tr><th>Purchase date</th><th>Product</th><th>Supplier</th><th>Unit</th><th>Price</th></tr></thead>
              <tbody>{imported.map(row => <tr key={row.id}>
                <td>{row.date}</td><td>{row.product}</td><td>{row.supplier}</td>
                <td>{row.unit}</td><td>{formatINR(row.unitPaise)}</td>
              </tr>)}</tbody>
            </table>
          </div>
        </details>}
        <hr className="rule" />
        <h2>Supplier messages and scans</h2>
        <p className="meta">Open a requirement to review a WhatsApp export, voice note or scanned supplier quotation. For invoices, open the purchase order.</p>
        <div className="row"><Link className="btn" href="/app/requirements">Choose requirement</Link>
          <Link className="btn btn-ghost" href="/app/orders">Choose order</Link></div>
      </div>}
      {selected === "alerts" ? (
        <Card
          title={inbox.notifications.length ? "Notifications" : undefined}
          actions={
            unreadCount > 0 && !isViewer ? (
              <ActionForm action={markAllNotificationsRead} submitLabel="Mark all read" inline>
                <input type="hidden" name="scope" value="all" />
              </ActionForm>
            ) : inbox.notifications.length ? (
              <Badge tone={unreadCount > 0 ? "solid" : "outline"}>
                {unreadCount > 0 ? `${unreadCount} unread` : "All caught up"}
              </Badge>
            ) : null
          }
        >
          {inbox.notifications.length === 0 ? (
            <EmptyState
              title="No notifications yet"
              description="You’ll see approvals, delivery delays and invoice discrepancies here."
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
                      <Link className="btn btn-ghost btn-sm" href={notif.linkUrl === "/app/inbox" ? "/app/inbox?view=messages" : notif.linkUrl}>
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
      ) : null}

      {selected === "conversations" && <SupplierConversations orgId={user.orgId} requirement={requirement}
        draft={!isViewer && process.env.LOCAL_AI === "true" ? draftLocalQuestion : undefined} />}
      {focused && <Link className="link" href="/app/inbox?view=messages">All supplier replies</Link>}
      {selected === "messages" ? (
        <Card title={inbox.inboundMessages.length ? "Supplier replies" : undefined}>
          {inbox.inboundMessages.length === 0 ? (
            <EmptyState
              title="No supplier replies yet"
              description="Incoming quotes from WhatsApp and email appear here for review."
            />
          ) : (
            <div className="stack">
              {inbox.inboundMessages.map((msg) => {
                const draft = safeParseQuoteJson(msg.parsedJson);
                const matches = targets.filter(item => item.supplierId === msg.supplierId &&
                  (msg.requirementId === null || item.requirementId === msg.requirementId));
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

                    {msg.requirementId && msg.status !== "dismissed" && (
                      <Link className="link-button" href={"/app/inbox?view=conversations&requirement=" + msg.requirementId}>
                        {msg.status === "confirmed" ? "View conversation" : "Check suggested match"} · {inbox.openRequirements.find(r => r.id === msg.requirementId)?.productName ?? "Requirement"}
                      </Link>
                    )}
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

                    {msg.linkedNegotiationId && <Link className="link"
                      href={`/app/negotiations/${msg.linkedNegotiationId}#round-${msg.linkedRound}`}>
                      View recorded supplier offer · Round {msg.linkedRound} →
                    </Link>}
                    {msg.status === "pending_review" && !isViewer ? (
                      <div className="stack-sm">
                        {matches.length > 0 && <div className="stack-sm">
                          <strong>Revise an existing offer</strong>
                          <p className="meta">Check the supplier and order before using this message. Each reply can be recorded once.</p>
                          {matches.map(item => <div key={item.id} className="spread">
                            <span>{item.requirementTitle} · {item.quantity.toLocaleString("en-IN")} {item.unit} · {formatINR(item.revisedTotal ?? item.initialLandedTotalPaise)} landed</span>
                            <Link className="btn btn-sm" href={`/app/negotiations/${item.id}?reply=${encodeURIComponent(msg.id)}`}>
                              Review revision →
                            </Link>
                          </div>)}
                        </div>}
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
                                    defaultValue={msg.requirementId ?? ""}
                                    required
                                  >
                                    <option value="" disabled>Choose a requirement</option>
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
                                    defaultValue={msg.supplierId ?? ""}
                                    required
                                  >
                                    <option value="" disabled>Choose a supplier</option>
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
      ) : null}

      {selected === "sent" ? (
        <Card title={inbox.outboundMessages.length ? "Outgoing messages" : undefined}>
          {inbox.outboundMessages.length === 0 ? (
            <EmptyState
              title="No outgoing messages"
              description="Send a quote request or counteroffer to track its status here."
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
                    {out.recipient} · {formatDateTime(out.createdAt)}
                  </div>
                  <details className="disclosure">
                    <summary>Message</summary>
                    <pre>{out.body}</pre>
                  </details>
                  {out.errorMessage ? (
                    <p className="hint" style={{ margin: 0 }}>
                      Error: {out.errorMessage}
                    </p>
                  ) : null}
                  {out.status === "failed" && !isViewer ? (
                    <ActionForm
                      action={retryOutboundMessage}
                      submitLabel="Retry send"
                      confirmSubmit="Retry this saved message now?"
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
      ) : null}

      {selected === "documents" ? (
        <Card title={inbox.documents.length ? "Uploaded documents" : undefined}>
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
      ) : null}
    </div>
  );
}
