import Link from "next/link";
import { ActionForm } from "@/components/action-form";
import { Card, PageHeader } from "@/components/ui";
import { choosePurchase } from "@/app/actions/buying";
import { purchases, type Thread } from "@/lib/buying-store";
import { formatINR } from "@/lib/format";
import { requireUser } from "@/lib/session";
import { getOrganization, getSuppliers } from "@/lib/queries";
import { gmailSession } from "@/lib/gmail";
import { AgentStatus, type AgentTone } from "@/components/agent-status";
import { maxAsks, type DeliveryStatus, type Purchase } from "@/lib/buying";
import { whatsappConfig } from "@/lib/whatsapp";

const ticks: Record<DeliveryStatus, string> = { sent: "✓ Sent", delivered: "✓✓ Delivered", read: "✓✓ Read", failed: "Not delivered" };
const via = (p: Purchase) => p.channel === "whatsapp" ? "WhatsApp" : "Gmail";

const possessive = (name: string) => name + (/s$/i.test(name) ? "’" : "’s");
const clip = (text: string) => text.length > 220 ? text.slice(0, 220).trimEnd() + "…" : text;

// What the agent last did, derived from the conversation itself.
function agentStatus(p: Purchase): { tone: AgentTone; title: string; detail: string; preview?: string } | null {
  const last = p.messages.at(-1);
  const total = p.price ? formatINR(p.price * p.quantity) : "";
  if (p.phase === "sending") return { tone: "sent", title: "Agent is sending a message",
    detail: p.channel === "whatsapp" ? "Messaging +" + p.phone + " on WhatsApp." : "Emailing " + p.email + "." };
  if (p.phase === "failed") return p.error
    ? { tone: "help", title: "WhatsApp couldn't deliver the message", detail: p.error }
    : { tone: "help", title: "Send unconfirmed", detail: `Check ${p.channel === "whatsapp" ? "the WhatsApp chat" : "Gmail Sent"} before starting another request.` };
  if (p.phase === "decision") return { tone: "done", title: "Agent finished negotiating",
    detail: `${possessive(p.supplier)} final offer is ${formatINR(p.price!)} per piece after ${p.rounds} ${p.rounds === 1 ? "counteroffer" : "counteroffers"}.` };
  if (p.phase === "pay") return { tone: "done", title: "Agent received payment details", detail: "Pay " + total + " below, then mark payment done." };
  if (p.phase !== "quote" && p.phase !== "method") return null;
  if (last?.from === "supplier") return { tone: "help", title: "Agent needs your help",
    detail: `Still unclear after ${maxAsks} clarification requests. Reply to ${p.supplier} in ${via(p)}.`, preview: clip(last.text) };
  const kind = last?.kind ?? (p.phase === "method" ? "payment" : p.counter ? "counter" : "request");
  const unclear = [...p.messages].reverse().find(m => m.from === "supplier")?.text;
  if (kind === "clarify") return { tone: "clarify", title: "Agent needs clarification",
    detail: `${possessive(p.supplier)} reply was unclear, so the agent asked them to restate ${p.phase === "method" ? "their UPI ID or payment link" : "one price per piece"} (${p.asks ?? 1} of ${maxAsks}).`,
    preview: unclear && clip(unclear) };
  if (kind === "payment") return { tone: "sent", title: "Agent sent message",
    detail: `Confirmed ${formatINR(p.price!)} per piece and asked ${p.supplier} how to pay ${total}.` };
  if (kind === "counter") return { tone: "sent", title: "Agent sent message",
    detail: `Counteroffer ${p.rounds} of 2: ${formatINR(p.counter!)} per piece. Waiting for ${possessive(p.supplier)} reply.` };
  return { tone: "sent", title: "Agent sent message", detail: `Asked ${p.supplier} for a price per piece. Waiting for their reply.` };
}

function Choice({ row, action, label }: { row: Thread; action: string; label: string }) {
  return <ActionForm action={choosePurchase} inline submitLabel={label}
    submitClassName={action === "deny" ? "btn btn-ghost" : "btn"}>
    <input type="hidden" name="id" value={row.id} />
    <input type="hidden" name="revision" value={row.revision} />
    <input type="hidden" name="action" value={action} />
  </ActionForm>;
}

export default async function Inbox() {
  const user = await requireUser();
  const rows = purchases(user.orgId);
  const buyer = user.role !== "viewer";
  const session = await gmailSession();
  const hasContacts = getSuppliers(user.orgId).some(s => s.email || s.phone);
  const whatsapp = !!whatsappConfig();
  const threshold = getOrganization(user.orgId)?.approvalThresholdPaise ?? 0;
  const pending = rows.filter(r => !["denied", "placed"].includes(r.data.phase));
  const closed = rows.filter(r => !pending.includes(r));
  return <div className="app-page buying-page">
    <PageHeader title="Inbox" actions={buyer && <Link className="btn" href={hasContacts ? "/app/requirements" : "/app/suppliers"}>
      {hasContacts ? "New requirement" : "Add supplier"}</Link>} />
    {buyer && !session?.connected && !whatsapp && <Card title="Connect Gmail" description="Allow ProcurePilot to send price requests, read replies and negotiate in the same email thread.">
      {session ? <a className="btn" href="/api/auth/gmail/start">Connect Gmail</a> : <p>Configure Gmail in Settings first.</p>}
    </Card>}
    {!rows.length && <Card title="No requests yet"><p>Add a supplier and send your first requirement. Prices and payment requests will appear here.</p></Card>}
    {pending.some(r => ["quote","method","approved"].includes(r.data.phase)) && buyer && <p className="meta">WhatsApp replies appear instantly; Gmail replies within a few seconds while this page is open. Up to two counteroffers per request.</p>}
    {[...pending, ...closed].map(row => {
      const p = row.data;
      const total = (p.price ?? 0) * p.quantity;
      const above = !!p.price && p.price > p.limit;
      const needsOwner = !!threshold && total >= threshold && user.role !== "owner";
      const waiting = p.phase === "quote" || p.phase === "method";
      const wa = p.channel === "whatsapp";
      // WhatsApp replies arrive by webhook for everyone; Gmail needs the original buyer's mailbox.
      const canSync = wa || (user.id === row.creator && row.mailbox === session?.connected?.email);
      const status = agentStatus(p);
      return <Card key={row.id} title={p.material} description={p.supplier + " · " + p.quantity + " pieces"}
        actions={<span className={"channel-badge" + (wa ? " is-whatsapp" : "")}>{via(p)}</span>}>
        <div className="stack-sm">
          {status && <AgentStatus id={row.id} channel={wa ? "whatsapp" : "email"} live={waiting && canSync} {...status} />}
          {waiting && !canSync && <p className="meta">Sync requires the original buyer to connect {row.mailbox}.</p>}
          {p.phase === "decision" && <div className="stack-sm">
            <strong>{above ? "Decline recommended" : "Suggested settlement"} · {formatINR(p.price!)} per piece</strong>
            <p>{formatINR(total)} total · {p.rounds} {p.rounds === 1 ? "counteroffer" : "counteroffers"} · Maximum {formatINR(p.limit)} per piece</p>
            {above ? <p>Over your maximum. Confirmation is blocked.</p> : needsOwner ? <p>Owner approval required.</p> : null}
            {!above && !needsOwner && buyer && <p className="meta">Confirm to ask {p.supplier} for payment details.</p>}
            {buyer && <div className="row">{!above && !needsOwner && <Choice row={row} action="confirm" label="Confirm" />}
              <Choice row={row} action="deny" label="Deny" /></div>}
          </div>}
          {p.phase === "approved" && <p>Confirmed. The original buyer’s Gmail session will request payment details.</p>}
          {p.phase === "failed" && wa && p.error && buyer && <div className="row"><Choice row={row} action="retry" label="Resend now" /></div>}
          {p.phase === "pay" && p.payment && <>
            <strong>{formatINR(total)} due · {p.payment.label}</strong>
            <p>Check the recipient and total in your payment app. Mark done only after payment succeeds.</p>
            {buyer && <div className="row">
              <a className="btn" href={p.payment.url} target="_blank" rel="noopener noreferrer">{p.payment.url.startsWith("upi:") ? "Pay by UPI" : "Open checkout"}</a>
              <Choice row={row} action="paid" label="Payment done" />
            </div>}
          </>}
          {p.phase === "placed" && <strong>Payment done · Order placed · {formatINR(total)}</strong>}
          {p.phase === "denied" && <p>Declined · No order placed</p>}
          <details className="disclosure">
            <summary>Conversation · {wa ? "+" + p.phone : p.email}</summary>
            <p className="meta">MRP {formatINR(p.mrp)} · Maximum {formatINR(p.limit)} per piece</p>
            {p.messages.map(m => <div key={m.id} className={"card-muted" + (wa ? " chat-bubble is-" + m.from : "")}>
              <strong>{m.from === "agent" ? "ProcurePilot" : p.supplier}</strong>
              <p style={{whiteSpace:"pre-wrap"}}>{m.text}</p>
              {wa && m.from === "agent" && m.status && <span className="meta chat-ticks">{ticks[m.status]}</span>}</div>)}
            {buyer && ["quote","failed"].includes(p.phase) && <Choice row={row} action="deny" label="Stop request" />}
          </details>
        </div>
      </Card>;
    })}
  </div>;
}
