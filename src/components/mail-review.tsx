"use client";

import { useMemo, useState, type ReactNode } from "react";
import { analyzeMail } from "@/lib/mail-agent";
import { formatINR } from "@/lib/format";
import { draftLocalQuestion } from "@/app/actions/negotiations";
import { ValueChart } from "./value-chart";
import { CopyButton } from "./copy-button";

type Offer = ReturnType<typeof analyzeMail>["offers"][number];

function OfferDetails({ offer, localAI }: { offer: Offer; localAI: boolean }) {
  const [question, setQuestion] = useState<string | null>(null);
  async function draft() {
    setQuestion("");
    const result = await draftLocalQuestion(offer.priority).catch(() => null);
    setQuestion(result ?? "The local model is unavailable or its draft failed review.");
  }
  return <details className="disclosure mail-offer">
    <summary>
      <span>{offer.name}{offer.ref && <small className="meta"> · {offer.ref}</small>}</span>
      <span>{offer.stated === null ? "Total missing" : formatINR(offer.stated)}</span>
    </summary>
    <div className="stack-sm">
      {offer.items.map((item, i) => <div key={i} className="spread">
        <span>{item.name} · {item.quantity ?? "?"} × {formatINR(item.price)}{item.minimum && " (minimum " + item.minimum + ")"}</span>
        <strong>{item.total === null ? "Check quantity" : formatINR(item.total)}</strong>
      </div>)}
      <div className="spread"><span>Freight</span><strong>{offer.freight === null ? "Unquoted" : offer.freight === 0 ? "Included" : formatINR(offer.freight)}</strong></div>
      <p className="meta">{offer.basis ?? "GST basis unknown"} · {offer.validity ? "Valid through " + offer.validity : "No expiry stated"}</p>
      <p><strong>Delivery</strong> · {offer.delivery || "Unspecified"}</p>
      <p><strong>Payment</strong> · {offer.payment || "Unspecified"}</p>
      {offer.alternative && <p>Separate option · {offer.alternative}</p>}
      {!!offer.risks.length && <ul className="mail-risks">{offer.risks.map((risk,i) => <li key={i}>{risk}</li>)}</ul>}
      <div className="card-muted stack-sm">
        <span className="eyebrow">Next step</span>
        <strong>{offer.action}</strong>
        {localAI && <>
          <div><button className="btn btn-ghost btn-sm" disabled={question === ""} type="button" onClick={draft}>
            {question === "" ? "Drafting…" : "Draft a question with local AI"}
          </button></div>
          <span className="meta">Only the negotiation topic goes to the local model.</span>
          {question && <div className="stack-sm" role="status"><p>{question}</p>
            {question.endsWith("?") && <div><CopyButton text={question} /></div>}
          </div>}
        </>}
      </div>
    </div>
  </details>;
}

export function MailReview({ body, localAI, children }: { body: string; localAI: boolean; children?: ReactNode }) {
  const { offers, ranked, difference, due, single, gap } = useMemo(() => analyzeMail(body), [body]);
  const best = ranked[0];
  const others = offers.filter(o => !ranked.includes(o));
  return <div className="mail-review">
    <section className="stack">
      {single ? <>
        <h3>Message details</h3>
        <p className="meta">Check each suggested field against the source. Use separate quotes for different suppliers.</p>
        <dl className="mail-fields">
          <dt>Price candidate</dt><dd>{single.unitPricePaise ? formatINR(single.unitPricePaise) : "Check source"}</dd>
          <dt>Freight</dt><dd>{single.transportPaise ? formatINR(single.transportPaise) : "Check source"}</dd>
          <dt>Minimum order</dt><dd>{single.moq ?? "Unspecified"}</dd>
          <dt>Lead time</dt><dd>{single.deliveryDays ? single.deliveryDays + " days" : "Unspecified"}</dd>
          <dt>Payment</dt><dd>{single.paymentTerms || "Unspecified"}</dd>
        </dl>
        {single.warnings.map(w => <p key={w} className="meta">{w}</p>)}
        {children}
      </> : <>
        <div className="stack-sm">
          <span className="eyebrow">{offers.length} offers · {ranked.length} comparable{due && " · Due " + due}</span>
          <h3>{best && ranked.length > 1
            ? gap === 0 ? "Lowest totals are tied" : best.name + " is " + difference + " below the next offer"
            : "Check the order before comparing prices"}</h3>
          <p className="meta">Local extraction checks item quantities, freight and arithmetic. Verify specifications, dates and tax before deciding.</p>
        </div>
        {best && <div className="stack-sm">
          <span className="eyebrow">{best.basis} · Freight included</span>
          <ValueChart label="Comparable order totals" rows={ranked.map(o => ({label: o.name, paise: o.computed!}))} />
          <p>{best.payment && "Payment · " + best.payment}</p>
          <p>{best.action}</p>
          {ranked.map(o => <OfferDetails key={offers.indexOf(o)} offer={o} localAI={localAI} />)}
        </div>}
        {!!others.length && <div className="stack-sm">
          <span className="eyebrow">Excluded from comparison</span>
          {others.map(o => <div className="stack-sm" key={offers.indexOf(o)}>
            <OfferDetails offer={o} localAI={localAI} />
            <p className="meta">{o.risks.join(" ") || "Check differing tax treatments."}</p>
          </div>)}
        </div>}
        <p className="meta">Private comparison only. A grouped email cannot be saved as one supplier quote.</p>
      </>}
    </section>
    <aside className="stack-sm">
      <span className="eyebrow">Original message</span>
      <pre tabIndex={0}>{body}</pre>
    </aside>
  </div>;
}
