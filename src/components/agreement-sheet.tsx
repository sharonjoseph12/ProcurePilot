"use client";

import * as Sheet from "@radix-ui/react-dialog";
import type { agreementReview } from "@/lib/agreement-review";
import type { ActionState } from "@/lib/action-state";
import { deliveryRisk } from "@/lib/buying-queue";
import { formatDate, formatINR, todayIST } from "@/lib/format";
import { ActionForm } from "./action-form";

type Review = ReturnType<typeof agreementReview>;

export function AgreementSheet({ terms, action }: {
  terms: Review;
  action: (state: ActionState, data: FormData) => Promise<ActionState>;
}) {
  if (terms.error) return <p className="meta">{terms.error}</p>;
  const timing = deliveryRisk(todayIST(), terms.deliveryBy, terms.deliveryDays);
  const override = terms.limit !== null && terms.landedUnit > terms.limit;
  const approval = terms.role === "buyer" && terms.threshold > 0 && terms.total >= terms.threshold;
  if (override && terms.role !== "owner") {
    return <p className="meta">Above the unit limit. Ask an owner to review or negotiate a lower price.</p>;
  }
  const rows = [
    [formatINR(terms.price) + " × " + terms.quantity.toLocaleString("en-IN"), formatINR(terms.price * terms.quantity)],
    [terms.included ? "GST included" : "GST extra", formatINR(terms.gst)],
    ["Freight", formatINR(terms.freight)],
    ["Packing & extras", formatINR(terms.packaging + terms.other)],
    ["Delivery", terms.deliveryDays === null ? "Not stated" : terms.deliveryDays + " days"],
    ["Payment", terms.payment || (terms.creditDays === null ? "Not stated" : terms.creditDays + " days credit")],
    ["Valid through", terms.validity ? formatDate(terms.validity) : "Not stated"],
    ["Unit limit", terms.limit === null ? "None set" : formatINR(terms.limit)],
  ];
  return (
    <Sheet.Root>
      <Sheet.Trigger className="btn btn-ghost btn-sm" aria-label={"Review agreement with " + terms.supplierName}>
        Review agreement
      </Sheet.Trigger>
      <Sheet.Portal>
        <Sheet.Overlay className="sheet-overlay data-[state=open]:animate-in data-[state=closed]:animate-out fade-in fade-out" />
        <Sheet.Content className="workspace-sheet agreement-sheet data-[state=open]:animate-in data-[state=closed]:animate-out slide-in-from-right-full slide-out-to-right-full">
          <div className="spread">
            <p className="eyebrow">{terms.round ? "Supplier offer · Round " + terms.round : "Original quote"}</p>
            <Sheet.Close className="btn btn-ghost btn-sm sheet-close" aria-label="Close review">×</Sheet.Close>
          </div>
          <div>
            <Sheet.Title className="sheet-title">{terms.supplierName}</Sheet.Title>
            <Sheet.Description className="meta">
              {terms.product} · {terms.quantity.toLocaleString("en-IN")} {terms.unit}
              {terms.destination && " · " + terms.destination}
              {terms.deliveryBy && " · Due " + formatDate(terms.deliveryBy)}
            </Sheet.Description>
          </div>
          {timing && <p className="card card-tight"><strong>Check delivery</strong> · {timing}</p>}
          <div className="agreement-total">
            <span className="eyebrow">Landed total</span>
            <strong>{formatINR(terms.total)}</strong>
            <span className="meta">{formatINR(terms.landedUnit)} per {terms.unit}</span>
          </div>
          <dl>{rows.map(([label, value]) => (
            <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
          ))}</dl>
          {terms.notes && <p className="meta">{terms.notes}</p>}
          <p className="meta">{approval
            ? "An owner must approve this total. The review threshold is " + formatINR(terms.threshold) + "."
            : "Approval selects this supplier. Create the order separately."}</p>
          <ActionForm action={action} submitLabel={approval ? "Submit for owner approval" : "Approve agreement"}>
            <input type="hidden" name="reviewVersion" value={terms.version} />
            <input type="hidden" name={terms.negotiationId ? "negotiationId" : "quoteId"} value={terms.negotiationId ?? terms.quoteId} />
            {override && <label className="stack-sm">Reason for exceeding the unit limit
              <input className="input" name="overrideReason" maxLength={500} required />
            </label>}
            <label className="stack-sm">Agreement note (optional)
              <input className="input" name="outcomeNote" maxLength={500} defaultValue={terms.outcome} />
            </label>
          </ActionForm>
        </Sheet.Content>
      </Sheet.Portal>
    </Sheet.Root>
  );
}
