import { ThreadQuestion } from "./thread-question";
import { ValueChart } from "./value-chart";
import Link from "next/link";
import { conversationRequirements, supplierThreads } from "@/lib/conversations";
import { getChannelStatus } from "@/lib/channels";
import { formatDate, formatDateTime } from "@/lib/format";
import { EmptyState } from "./ui";

export function SupplierConversations({ orgId, requirement, draft }: {
  orgId: string; requirement?: string; draft?: (priority: string) => Promise<string | null>;
}) {
  const choices = conversationRequirements(orgId);
  const current = choices.find(row => row.id === requirement) ?? choices[0];
  if (!current) return <EmptyState title="Start with a purchase requirement"
    description="Choose the product and quantity before contacting suppliers."
    action={<Link className="btn" href="/app/requirements">Requirements</Link>} />;
  const threads = supplierThreads(orgId, current.id);
  const channels = getChannelStatus(orgId);
  return <section className="stack conversations">
    <form className="thread-filter" method="get" action="/app/inbox">
      <input type="hidden" name="view" value="conversations" />
      <label className="stack-sm">Purchase requirement
        <select className="select" name="requirement" key={current.id} defaultValue={current.id}>
          {choices.map(row => <option key={row.id} value={row.id}>
            {row.title} · {row.quantity.toLocaleString("en-IN")} {row.unit} · {formatDate(row.createdAt)}
          </option>)}
        </select>
      </label>
      <button className="btn" type="submit">Show conversations</button>
    </form>
    <div className="spread">
      <div>
        <h2>{threads.length} supplier {threads.length === 1 ? "conversation" : "conversations"}</h2>
        <p className="meta">WhatsApp · {channels.whatsapp.configured ? channels.whatsapp.provider + " configured" : "Manual"}
          {"   /   "}Email · {channels.email.configured ? "Resend configured" : "Manual"}</p>
      </div>
      <Link className="btn btn-ghost btn-sm" href={"/app/requirements/" + current.id + "#supplier-outreach"}>Supplier outreach</Link>
    </div>
    {threads.length === 0 && <p>Use supplier outreach to prepare a separate quotation request for each supplier.</p>}
    {threads.map((thread, i) => (
      <details key={thread.id + current.id} className="disclosure" open={i === 0}>
        <summary>
          <strong>{thread.name}</strong>
          <span className="meta">{thread.entries.at(-1)?.label}</span>
        </summary>
        {[...new Set(thread.entries.map(e => e.series).filter(Boolean))].map(series => {
          const rows = thread.entries.flatMap(e => e.series === series && e.paise !== undefined
            ? [{ label: e.label, paise: e.paise, href: e.href }] : []);
          return rows.length > 1 && <ValueChart key={series} label="Landed totals by negotiation round" rows={rows} />;
        })}
        <ol className="thread-events">
          {thread.entries.map((entry, index) => <li key={index}>
            <div className="spread">
              <strong>{entry.label}</strong>
              <time className="meta" dateTime={entry.date}>{formatDateTime(entry.date)}</time>
            </div>
            <p>{entry.text}</p>
            {entry.href && <Link className="link-button" href={entry.href}>{entry.action}</Link>}
          </li>)}
        </ol>
        {draft && <ThreadQuestion draft={draft} />}
      </details>
    ))}
    <Link className="link" href="/app/inbox?view=messages">Review all replies, including unmatched messages</Link>
  </section>;
}
