"use client";

import { useMemo, useState, type ReactNode } from "react";
import { analyzeMail, offerFollowUp } from "@/lib/mail-agent";
import { formatINR } from "@/lib/format";
import { draftLocalQuestion } from "@/app/actions/negotiations";
import { FluidNav } from "./fluid-nav";
import { ValueChart } from "./value-chart";
import { CopyButton } from "./copy-button";

type Offer = ReturnType<typeof analyzeMail>["offers"][number];

function OfferDetails({ offer, localAI, due }: { offer: Offer; localAI: boolean; due?: string }) {
  const [message, setMessage] = useState(() => offerFollowUp(offer, due));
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
      {offer.comparable && <p><strong>Estimated advance</strong> · {offer.advance === null ? "Confirm with supplier" : formatINR(offer.advance)}</p>}
      {!!offer.risks.length && <ul className="mail-risks">{offer.risks.map((risk,i) => <li key={i}>{risk}</li>)}</ul>}
      <div className="card-muted stack-sm">
        <span className="eyebrow">Next step</span>
        <strong>{offer.action}</strong>
        <details className="disclosure">
          <summary>Prepare follow-up</summary>
          <div className="stack-sm">
            <label className="stack-sm">Message for {offer.name}
              <textarea className="textarea" rows={8} value={message} onChange={event => setMessage(event.target.value)} />
            </label>
            <p className="meta">Check the recipient and terms before sharing. Edits stay here until you close the review.</p>
            {!!message.trim() && <div><CopyButton key={message} text={message} label="Copy follow-up" /></div>}
          </div>
        </details>
        {localAI && <>
          <div><button className="btn btn-ghost btn-sm" disabled={question === ""} type="button" onClick={draft}>
            {question === "" ? "Drafting…" : "Draft a question with local AI"}
          </button></div>
          <span className="meta">Only the negotiation topic goes to the local model.</span>
          {question && <div className="stack-sm" role="status"><p>{question}</p>
            {question.endsWith("?") && <div className="row">
              <CopyButton text={question} label="Copy question" />
              <button className="btn btn-ghost btn-sm" type="button" disabled={message.includes(question)}
                onClick={() => setMessage(current => [current.trim(), question].filter(Boolean).join("\n\n"))}>
                {message.includes(question) ? "Added to follow-up" : "Add to follow-up"}
              </button>
            </div>}
          </div>}
        </>}
      </div>
    </div>
  </details>;
}

export function MailReview({ body, localAI, children }: { body: string; localAI: boolean; children?: ReactNode }) {
  const [metric, setMetric] = useState<"total" | "advance">("total");
  const { offers, ranked, difference, due, single, gap, advanceGap } = useMemo(() => analyzeMail(body), [body]);
  const best = ranked[0];
  const advances = ranked.flatMap(o => o.advance === null ? [] : [{ label: o.name, paise: o.advance }])
    .sort((a, b) => a.paise - b.paise);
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
          {advances.length > 0 && <FluidNav label="Compare supplier costs" className="view-links">
            <button type="button" aria-current={metric === "total" ? "page" : undefined}
              onClick={() => setMetric("total")}>Order total</button>
            <button type="button" aria-current={metric === "advance" ? "page" : undefined}
              onClick={() => setMetric("advance")}>Advance</button>
          </FluidNav>}
          <span className="eyebrow">{best.basis} · {metric === "total" ? "Freight included" : "Estimated advance"}</span>
          {metric === "total" ? <ValueChart label="Comparable order totals" rows={ranked.map(o => ({label: o.name, paise: o.computed!}))} /> :
            <ValueChart label="Estimated advances" rows={advances} />}
          {advanceGap !== null && <p><strong>{advanceGap === 0 ? "Same estimated advance" :
            formatINR(Math.abs(advanceGap)) + (advanceGap > 0 ? " more" : " less") + " upfront"}</strong>
            {" "}with {best.name} compared with {ranked[1]?.name}.</p>}
          {advances.length > 0 && <p className="meta">Estimates apply the stated advance percentage to the quoted total with freight.
            {advances.length < ranked.length && " Offers without clear percentages are omitted from the advance chart."}</p>}
          {ranked.slice(0,2).map(o => <p key={offers.indexOf(o)}><strong>{o.name}</strong> · {o.payment || "Confirm payment terms"}</p>)}
          <p>{best.action}</p>
          {ranked.map(o => <OfferDetails key={offers.indexOf(o)} offer={o} localAI={localAI} due={due} />)}
        </div>}
        {!!others.length && <div className="stack-sm">
          <span className="eyebrow">Excluded from comparison</span>
          {others.map(o => <div className="stack-sm" key={offers.indexOf(o)}>
            <OfferDetails offer={o} localAI={localAI} due={due} />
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
