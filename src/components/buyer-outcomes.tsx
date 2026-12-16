import Link from "next/link";
import type { buyerOutcomes } from "@/lib/buyer-outcomes";
import { formatINR } from "@/lib/format";

type Outcomes = ReturnType<typeof buyerOutcomes>;

function CheckLink({ item }: { item: Outcomes["checks"][number] }) {
  return (
    <Link className="billing-check" href={`/app/orders/${item.id}#billing-review`}>
      <span>
        <strong>{item.supplier}</strong>
        <span className="meta">{item.product} · {item.poNumber}</span>
      </span>
      <span>
        <strong>{formatINR(item.amount)}</strong>
        <span className="meta">{item.label}</span>
      </span>
      <span className="link-button">Review invoice</span>
    </Link>
  );
}

export function BuyerOutcomes({ data }: { data: Outcomes }) {
  const { checks, completed, verified, net, increases, reductions } = data;
  if (!checks.length && !completed) return null;
  return (
    <section className="buyer-outcomes" aria-label="Purchase outcomes">
      {checks.length > 0 && (
        <section className="billing-queue">
          <p className="eyebrow">Buyer review</p>
          <h2>Check before payment</h2>
          <p className="meta">Largest differences first. Confirm charges and receipts with the supplier.</p>
          {checks.slice(0, 3).map(item => <CheckLink key={item.id} item={item} />)}
          {checks.length > 3 && <details>
            <summary>Show {checks.length - 3} more</summary>
            {checks.slice(3).map(item => <CheckLink key={item.id} item={item} />)}
          </details>}
        </section>
      )}
      {completed > 0 && (
        <section className="invoice-outcomes">
          <p className="eyebrow">Completed orders · All time</p>
          <h2>{verified.length === 0 ? "Awaiting invoice evidence" :
            net === 0 ? "No net change" : formatINR(Math.abs(net)) + (net > 0 ? " net savings" : " net extra cost")}</h2>
          <p className="meta">{verified.length} of {completed} completed orders verified against invoices.</p>
          {verified.length > 0 ? (
            <details>
              <summary>See the calculation</summary>
              <p className="meta">Original supplier quote less recorded invoices. Payment status is tracked separately by accounts.</p>
              <div className="spread">
                <span>Reductions {formatINR(reductions)}</span>
                <span>Extra costs {formatINR(increases)}</span>
              </div>
              {verified.map(item => (
                <Link key={item.id} href={`/app/orders/${item.id}#savings-receipt`} className="outcome-source">
                  <strong>{item.supplier} · {item.poNumber}</strong>
                  <span>{formatINR(item.quote)} quoted → {formatINR(item.billed)} billed</span>
                  <span>{item.actual === 0 ? "Unchanged" : formatINR(Math.abs(item.actual)) + (item.actual > 0 ? " lower" : " higher")}</span>
                </Link>
              ))}
            </details>
          ) : <p className="meta">Check that ordered, received, inspected, accepted and invoiced quantities match.</p>}
        </section>
      )}
    </section>
  );
}
