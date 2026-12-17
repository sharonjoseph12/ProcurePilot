"use client";

import { useMemo, useState, type ReactNode } from "react";
import { analyzeMail, offerFollowUp } from "@/lib/mail-agent";
import { formatINR } from "@/lib/format";
import { draftLocalQuestion } from "@/app/actions/negotiations";
import { FluidNav } from "./fluid-nav";
import { CopyButton } from "./copy-button";

type Offer = ReturnType<typeof analyzeMail>["offers"][number];

function OfferDetails({ offer, localAI, due, chart }: {
  offer: Offer; localAI: boolean; due?: string;
  chart?: { metric: "total" | "advance"; max: number };
}) {
  const amount = chart?.metric === "advance" ? offer.advance : offer.stated;
  const [message, setMessage] = useState(() => offerFollowUp(offer, due));
  const [question, setQuestion] = useState<string | null>(null);
  async function draft() {
    setQuestion("");
    const result = await draftLocalQuestion(offer.priority).catch(() => null);
    setQuestion(result ?? "The local model is unavailable or its draft failed review.");
  }
  return <details className="disclosure mail-offer">
    <summary>
      <span className="offer-line">
        <span>{offer.name}</span>
        <strong>{amount === null ? (chart ? "Unknown" : "No total") : formatINR(amount)}</strong>
        {chart && amount !== null && <span className="bar-track" aria-hidden>
          <i style={{ width: 100 * amount / chart.max + "%" }} />
        </span>}
        {!chart && <small>{offer.risks[0] ?? "Different GST basis"}</small>}
      </span>
    </summary>
    <div className="stack-sm">
      <div className="spread">
        <strong>Quoted total {offer.ref && "· " + offer.ref}</strong>
        <strong>{offer.stated === null ? "Missing" : formatINR(offer.stated)}</strong>
      </div>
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
          {localAI && <div className="stack-sm">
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
          </div>}
        </details>
      </div>
    </div>
  </details>;
}

export function MailReview({ body, localAI, children }: { body: string; localAI: boolean; children?: ReactNode }) {
  const [metric, setMetric] = useState<"total" | "advance">("total");
  const { offers, ranked, difference, due, single, gap, advanceGap } = useMemo(() => analyzeMail(body), [body]);
  const best = ranked[0];
  const hasAdvance = ranked.some(o => o.advance !== null);
  const max = Math.max(1, ...ranked.map(o => metric === "total" ? o.computed! : o.advance ?? 0));
  const others = offers.filter(o => !ranked.includes(o));
  return <div className="mail-review">
    <section className="stack">
      {single ? <>
        <h3>Message details</h3>
        <p className="meta">Verify these suggestions against the original message.</p>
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
          <span className="meta">{ranked.length} of {offers.length} offers comparable{due && " · Due " + due}</span>
          <h3>{!best ? "Check terms before comparing"
            : gap === null ? best.name + " matches the order"
            : gap === 0 ? "Lowest totals are tied"
            : best.name + " costs " + difference + " less than " + ranked[1]!.name}</h3>
          {best && advanceGap !== null && <p>{best.name} requires {advanceGap === 0 ? "the same estimated advance as" :
            formatINR(Math.abs(advanceGap)) + (advanceGap > 0 ? " more" : " less") + " upfront (estimated) than"} {ranked[1]!.name}.</p>}
        </div>
        {best && <div className="stack-sm">
          {hasAdvance && <FluidNav label="Compare supplier costs" className="view-links">
            <button type="button" aria-current={metric === "total" ? "page" : undefined}
              onClick={() => setMetric("total")}>Order total</button>
            <button type="button" aria-current={metric === "advance" ? "page" : undefined}
              onClick={() => setMetric("advance")}>Advance</button>
          </FluidNav>}
          <p className="meta">{best.basis} · {metric === "total" ? "Total with freight" : "Estimated from the quoted total with freight"}</p>
          {ranked.map(o => <OfferDetails key={offers.indexOf(o)} offer={o} localAI={localAI} due={due} chart={{ metric, max }} />)}
        </div>}
        {!!others.length && <div className="stack-sm">
          <h4>Excluded from comparison ({others.length})</h4>
          {others.map(o => <OfferDetails key={offers.indexOf(o)} offer={o} localAI={localAI} due={due} />)}
        </div>}
        <p className="meta">Open an offer to verify terms and prepare a private reply. Save each quote separately.</p>
      </>}
    </section>
    <details className="disclosure">
      <summary>Original message</summary>
      <pre tabIndex={0}>{body}</pre>
    </details>
  </div>;
}
