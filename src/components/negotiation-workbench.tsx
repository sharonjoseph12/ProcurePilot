"use client";

import Link from "next/link";
import type { revisionDraft } from "@/lib/reply-revision";
import { useActionState, useRef, useState } from "react";
import { translatedOffer, type Priority, type ReplyLanguage } from "@/lib/reply";
import { draftLocalQuestion, rehearseScenario } from "@/app/actions/negotiations";
import { ValueChart } from "./value-chart";
import { SubmitButton } from "@/components/action-form";
import { CopyButton } from "@/components/copy-button";
import { Badge, Card, Field, SourceNote } from "@/components/ui";
import { IDLE, type ActionState } from "@/lib/action-state";
import { formatDateTime, formatDate, formatINR, paiseToRupeeInput } from "@/lib/format";
import { computeLandedCost, parseRupeesToPaise, type Paise } from "@/lib/money";
import {
  closestCounteroffer,
  discountWarning,
  generateCounterofferMessage,
  parseCreditDays,
  type SimulatorScenario,
} from "@/lib/negotiation";

type Props = {
  source: {
    id: string; channel: string; sender: string; receivedAt: string; body: string;
    draft: ReturnType<typeof revisionDraft>; validity: string | null;
  } | null;
  localAI: boolean;
  action: (state: ActionState, formData: FormData) => Promise<ActionState>;
  negotiationId: string;
  quantity: number;
  unit: string;
  productName: string;
  supplierName: string;
  contactName: string;
  gstRateBp: number;
  gstIncluded: boolean;
  maxUnitPaise: Paise | null;
  roundCount: number;
  supplierRound: number;
  proposal: Paise | null;
  blocker: string | null;
  target: Paise;
  initialLandedTotalPaise: Paise;
  current: {
    landedTotalPaise: Paise;
    landedUnitPaise: Paise;
    unitPricePaise: Paise;
    transportPaise: Paise;
    packagingPaise: Paise;
    otherPaise: Paise;
    deliveryDays: number | null;
    paymentTerms: string;
    creditDays: number | null;
    moq: number | null;
  };
  scenarios: SimulatorScenario[];
  canEdit: boolean;
};

export function NegotiationWorkbench({
  source,
  localAI,
  action,
  negotiationId,
  quantity,
  unit,
  productName,
  supplierName,
  contactName,
  gstRateBp,
  gstIncluded,
  maxUnitPaise,
  roundCount, supplierRound, proposal, blocker, target,
  initialLandedTotalPaise,
  current,
  scenarios,
  canEdit,
}: Props) {
  const [simulation, setSimulation] = useState<{ id: string; answer: string } | null>(null);
  async function rehearse(id: string) {
    setSimulation({ id, answer: "" });
    const answer = await rehearseScenario(negotiationId, id).catch(() => null);
    setSimulation({ id, answer: answer ?? "No usable response. Check the local model in Settings." });
  }
  const [language, setLanguage] = useState<ReplyLanguage>("en");
  const [priority, setPriority] = useState<Priority>("price");
  const [draftStatus, setDraftStatus] = useState("");
  const [drafting, setDrafting] = useState(false);
  const revision = useRef(0);
  function invalidateDraft() {
    revision.current++;
    setDraftStatus("");
  }
  const defaults = {
    actor: "buyer" as "buyer" | "supplier",
    kind: "counteroffer" as "counteroffer" | "supplier_offer" | "note",
    unitPrice: paiseToRupeeInput(current.unitPricePaise),
    transport: paiseToRupeeInput(current.transportPaise) || "0",
    packaging: paiseToRupeeInput(current.packagingPaise) || "0",
    other: paiseToRupeeInput(current.otherPaise) || "0",
    deliveryDays: current.deliveryDays !== null ? String(current.deliveryDays) : "",
    paymentTerms: current.paymentTerms,
    creditDays: current.creditDays !== null ? String(current.creditDays) : "",
    moq: current.moq !== null ? String(current.moq) : "",
    qualityTerms: "",
    rationale: "",
    message: "",
  };
  const [confirmed, setConfirmed] = useState(false);
  const [form, setForm] = useState<typeof defaults>(() => {
    if (!source) return defaults;
    const { draft } = source;
    return {
      ...defaults, actor: "supplier", kind: "supplier_offer",
      unitPrice: paiseToRupeeInput(draft.unitPricePaise),
      transport: paiseToRupeeInput(draft.transportPaise ?? current.transportPaise),
      packaging: paiseToRupeeInput(draft.packagingPaise ?? current.packagingPaise),
      other: paiseToRupeeInput(draft.otherPaise ?? current.otherPaise),
      deliveryDays: String(draft.deliveryDays ?? defaults.deliveryDays),
      paymentTerms: draft.paymentTerms || defaults.paymentTerms,
      creditDays: draft.paymentTerms ? String(draft.creditDays ?? "") : defaults.creditDays,
      moq: String(draft.moq ?? defaults.moq),
    };
  });
  const alternate = useRef<typeof form>({ ...defaults, actor: "supplier", kind: "supplier_offer", unitPrice: "" });
  const [reviewMessage, setReviewMessage] = useState(false);
  const editor = useRef<HTMLDetailsElement>(null);
  function showEditor() {
    if (!editor.current) return;
    editor.current.open = true;
    editor.current.querySelector<HTMLInputElement>("#roundUnitPrice")?.focus({ preventScroll: true });
    editor.current.scrollIntoView({ block: "start" });
  }
  const [state, formAction] = useActionState(action, IDLE);

  function update<K extends keyof typeof form>(key: K, value: (typeof form)[K]) {
    invalidateDraft();
    if (source) setConfirmed(false);
    if (form.actor === "buyer" && key !== "rationale") {
      setReviewMessage(key !== "message" && Boolean(form.message.trim()));
    }
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  function changeActor(actor: "buyer" | "supplier") {
    if (actor === form.actor) return;
    invalidateDraft();
    setForm(alternate.current);
    alternate.current = form;
  }

  function loadScenario(scenario: SimulatorScenario) {
    const buyer = form.actor === "buyer" ? form : alternate.current;
    if (Object.keys(defaults).some(key => buyer[key as keyof typeof buyer] !== defaults[key as keyof typeof defaults]) &&
        !window.confirm("Replace the current buyer draft with this counteroffer?")) return;
    if (form.actor === "supplier") alternate.current = form;
    setReviewMessage(false);
    setLanguage("en");
    showEditor();
    const draft = generateCounterofferMessage({
      supplierName,
      contactName,
      productName,
      quantity,
      unit,
      unitPricePaise: scenario.unitPricePaise,
      transportPaise: scenario.transportPaise,
      packagingPaise: scenario.packagingPaise,
      otherPaise: scenario.otherPaise,
      deliveryDays: scenario.deliveryDays,
      paymentTerms: scenario.paymentTerms,
      creditDays: scenario.creditDays,
      moq: scenario.moq,
    });
    invalidateDraft();
    setForm({
      actor: "buyer",
      kind: "counteroffer",
      unitPrice: paiseToRupeeInput(scenario.unitPricePaise),
      transport: paiseToRupeeInput(scenario.transportPaise) || "0",
      packaging: paiseToRupeeInput(scenario.packagingPaise) || "0",
      other: paiseToRupeeInput(scenario.otherPaise) || "0",
      deliveryDays: scenario.deliveryDays !== null ? String(scenario.deliveryDays) : "",
      paymentTerms: scenario.paymentTerms,
      creditDays: scenario.creditDays !== null ? String(scenario.creditDays) : "",
      moq: scenario.moq !== null ? String(scenario.moq) : "",
      qualityTerms: "",
      rationale: `${scenario.title}: ${scenario.description}`,
      message: draft,
    });
  }

  async function draftMessage(withAI: boolean) {
    if (!preview || !unitPaise || transportPaise === null || packagingPaise === null || otherPaise === null) return;
    const delivery = /^\d+$/.test(form.deliveryDays.trim())
      ? Number(form.deliveryDays.trim())
      : null;
    const moq = /^\d+$/.test(form.moq.trim()) ? Number(form.moq.trim()) : null;
    const creditDays = /^\d+$/.test(form.creditDays.trim())
      ? Number(form.creditDays.trim())
      : parseCreditDays(form.paymentTerms);
    const terms = {
      supplierName,
      contactName,
      productName,
      quantity,
      unit,
      unitPricePaise: unitPaise,
      transportPaise,
      packagingPaise,
      otherPaise,
      deliveryDays: delivery,
      paymentTerms: form.paymentTerms.trim(),
      creditDays,
      moq,
      qualityTerms: form.qualityTerms.trim(),
    };
    if (language !== "en") {
      update("message", translatedOffer(terms, language, priority));
      setDraftStatus("Local language template. Product names and custom terms are preserved. Review before sending.");
      return;
    }
    if (!withAI) {
      update("message", generateCounterofferMessage(terms));
      return;
    }
    const version = revision.current;
    setDrafting(true);
    setDraftStatus("Drafting on this device…");
    const question = await draftLocalQuestion(priority).catch(() => null);
    setDrafting(false);
    if (version !== revision.current) return;
    update("message", generateCounterofferMessage({ ...terms, question }));
    setDraftStatus(question
      ? "Qwen2.5 · Drafted locally. Review the question and terms before recording."
      : "Used the standard draft. The local model was unavailable or its question failed review. No cloud AI was used.");
  }

  const unitPaise = parseRupeesToPaise(form.unitPrice);
  const transportPaise = parseRupeesToPaise(form.transport.trim() || "0");
  const packagingPaise = parseRupeesToPaise(form.packaging.trim() || "0");
  const otherPaise = parseRupeesToPaise(form.other.trim() || "0");

  let preview: ReturnType<typeof computeLandedCost> | null = null;
  if (unitPaise !== null && unitPaise > 0 && transportPaise !== null && packagingPaise !== null && otherPaise !== null) {
    try {
      preview = computeLandedCost({
        unitPricePaise: unitPaise,
        quantity,
        gstRateBp,
        gstIncluded,
        transportPaise,
        packagingPaise,
        otherPaise,
      });
    } catch {
      preview = null;
    }
  }

  const warning = preview && unitPaise !== null
    ? discountWarning(current.unitPricePaise, unitPaise, current.landedTotalPaise, preview.landedTotalPaise)
    : null;
  const previewSavingsTotal = preview
    ? current.landedTotalPaise - preview.landedTotalPaise
    : 0;
  const previewSavingsUnit = preview
    ? current.landedUnitPaise - preview.landedUnitPaise
    : 0;
  const exceedsWalkAway =
    preview !== null &&
    maxUnitPaise !== null &&
    preview.landedUnitPaise > maxUnitPaise;

  const targetTotal = target * quantity;
  const gap = current.landedTotalPaise - targetTotal;
  const suggested = blocker ? undefined : closestCounteroffer(scenarios, current.landedTotalPaise, targetTotal);
  const needsReview = reviewMessage && form.kind === "counteroffer";
  const atTarget = !blocker && gap <= 0 && (maxUnitPaise === null || current.landedUnitPaise <= maxUnitPaise);

  return (
    <div className="stack">
      {!source && <>
      <Card title={gap > 0 ? `${formatINR(gap)} above target` : gap === 0 ? "At target" : `${formatINR(-gap)} below target`}
        description={`${supplierRound ? "Supplier round " + supplierRound : "Original quote"} · ${formatINR(current.landedUnitPaise)}/${unit} landed · ${current.deliveryDays === null ? "Delivery unconfirmed" : current.deliveryDays + " days to deliver"} · ${current.paymentTerms || "Payment terms unconfirmed"}`}>
        <div className="stack">
          <ValueChart label="Landed totals for the full order" rows={[
            { label: "Supplier offer", paise: current.landedTotalPaise },
            { label: "Order target", paise: targetTotal },
            ...(proposal !== null ? [{ label: "Your proposal", paise: proposal, href: `#round-${roundCount}` }] : []),
            ...(suggested ? [{ label: "Suggested ask", paise: suggested.landed.landedTotalPaise }] : []),
          ]} />
          <div className="stack-sm">
            <strong>{proposal !== null ? "Buyer proposal recorded" : blocker ? "Resolve before approval" :
              atTarget ? "Review the supplier’s terms" : suggested?.title ?? "Compare other terms"}</strong>
            <p className="meta">{blocker ?? (atTarget ? "Check delivery, payment and order minimum before approval." :
              suggested ? suggested.description + " Of the options compared, this asks for the smallest cut that meets your target without changing credit or volume." :
              "Check your limit and compare the available concessions before drafting.")}</p>
            {canEdit && <div className="row">
              {suggested && <button type="button" className="btn" onClick={() => loadScenario(suggested)}>Draft counteroffer</button>}
              {atTarget && <a className="btn" href="#agreement">Review agreement</a>}
              {proposal !== null && <a className="btn" href={`#round-${roundCount}`}>View proposal &amp; sharing options</a>}
              <button type="button" className="btn btn-ghost" onClick={() => { changeActor("supplier"); showEditor(); }}>Record supplier reply</button>
            </div>}
          </div>
        </div>
      </Card>
      <details className="disclosure">
        <summary>Compare {scenarios.length} counteroffers</summary>
      <Card
        title="Negotiation simulator"
        description="Compare landed costs and rehearse a supplier objection before you send an offer."
      >
        <div className="scenario-summary">
          <h3>Projected landed totals</h3>
          <ValueChart label="Landed cost comparison" rows={[
            {label: "Original quote", paise: initialLandedTotalPaise},
            ...(supplierRound ? [{ label: "Supplier offer", paise: current.landedTotalPaise }] : []),
            ...scenarios.map(s => ({label: s.title, paise: s.landed.landedTotalPaise})),
          ]} />
        </div>
        <div className="grid-2">
          {scenarios.map((scenario) => (
            <div
              key={scenario.id}
              className="card card-tight stack-sm"
              style={{ background: "var(--wash)" }}
            >
              <div className="spread">
                <strong style={{ fontSize: "0.95rem" }}>{scenario.title}</strong>
                <Badge tone={scenario.withinWalkAway ? "muted" : "outline"}>
                  {scenario.withinWalkAway ? "Within walk-away" : "Above walk-away"}
                </Badge>
              </div>
              <p className="meta">{scenario.description}</p>
              <div className="grid-2" style={{ gap: "0.5rem" }}>
                <div>
                  <span className="eyebrow">Landed / {unit}</span>
                  <div className="mono">
                    <strong>{formatINR(scenario.landed.landedUnitPaise)}</strong>
                  </div>
                </div>
                <div>
                  <span className="eyebrow">Savings vs initial</span>
                  <div className="mono">
                    {scenario.savingsTotalPaise >= 0 ? (
                      <>
                        {formatINR(scenario.savingsTotalPaise)} (
                        {(scenario.savingsBp / 100).toFixed(1)}%)
                      </>
                    ) : (
                      `−${formatINR(Math.abs(scenario.savingsTotalPaise))}`
                    )}
                  </div>
                </div>
              </div>
              <p className="hint" style={{ marginTop: 0 }}>
                {scenario.evidenceNote}
              </p>
              {simulation?.id === scenario.id && <div className="card-muted" role="status">
                <strong>Practice only · Simulated supplier</strong>
                <p>{simulation.answer || "Rehearsing locally…"}</p>
              </div>}
              {canEdit ? (
                <div className="row">
                  {localAI && <button type="button" className="btn btn-sm"
                    disabled={simulation?.answer === ""} onClick={() => rehearse(scenario.id)}>Rehearse with AI</button>}
                  <button
                    className="btn btn-ghost btn-sm"
                    type="button"
                    onClick={() => loadScenario(scenario)}
                  >
                    Load into counteroffer
                  </button>
                </div>
              ) : null}
            </div>
          ))}
        </div>
        <SourceNote>
          Practice questions use a concession category and prior agreement pattern. They are hypothetical and never sent or added to supplier history.
          Scenario acceptance probabilities are omitted until supported by a validated
          historical model.
        </SourceNote>
      </Card>

      </details>
      </>}
      {canEdit ? (
        <details className="disclosure" ref={editor} open={source ? true : undefined}>
          <summary>{source ? "Review supplier revision" : "Record a counteroffer, supplier reply or note"}</summary>
        <Card
          title={source ? `${supplierName} · ${formatINR(current.landedTotalPaise)} previous total` : "Record offer or counteroffer"}
          description={source ? "Recording adds a supplier offer and links the original reply. Approval is separate." : "What-if preview updates live. Recording appends an immutable round to the ledger."}
        >
          <form action={formAction} className="stack" onSubmit={invalidateDraft}>
            <input type="hidden" name="expectedRound" value={roundCount} />
            {source && <div className="card-muted stack-sm" style={{ overflowWrap: "anywhere" }}>
              <input type="hidden" name="inboundId" value={source.id} />
              <input type="hidden" name="actor" value="supplier" />
              <input type="hidden" name="kind" value="supplier_offer" />
              <div className="spread">
                <strong>{source.channel === "whatsapp" ? "WhatsApp" : "Email"} · {source.sender}</strong>
                <Link className="link" href={`/app/inbox?view=messages&reply=${encodeURIComponent(source.id)}`}>Back to reply</Link>
              </div>
              <span className="meta">{formatDateTime(source.receivedAt)}</span>
              <p tabIndex={0} style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere", maxHeight: "15rem", overflowY: "auto" }}>{source.body}</p>
              <SourceNote>Check the suggested fields against the original. Missing charges and terms carry over from the previous supplier offer.
                {source.draft.conflictingUnit
                  ? ` The reply is priced per ${source.draft.conflictingUnit}. Confirm the price per ${unit} before entering it.`
                  : !source.draft.unitPricePaise && " Enter the unit price manually."}</SourceNote>
              <p className="meta">GST {gstRateBp / 100}% {gstIncluded ? "included" : "extra"} · Validity {source.validity ? formatDate(source.validity) : "unstated"}. If tax or validity changed, save a new quote instead.</p>
            </div>}
            {!source && form.actor === "supplier" && <SourceNote>Enter the supplier’s price and check every term. Other fields start from the last supplier offer.</SourceNote>}
            <input type="hidden" name="negotiationId" value={negotiationId} />

            <div className="field-grid">
              {!source && <>
              <Field label="Party" htmlFor="actor" required>
                <select
                  className="select"
                  id="actor"
                  name="actor"
                  value={form.actor}
                  onChange={(e) =>
                    changeActor(e.target.value as "buyer" | "supplier")
                  }
                >
                  <option value="buyer">Buyer</option>
                  <option value="supplier">Supplier</option>
                </select>
              </Field>
              <Field label="Round type" htmlFor="kind" required>
                <select
                  className="select"
                  id="kind"
                  name="kind"
                  value={form.kind}
                  onChange={(e) =>
                    update(
                      "kind",
                      e.target.value as "counteroffer" | "supplier_offer" | "note",
                    )
                  }
                >
                  {form.actor === "buyer" ? (
                    <option value="counteroffer">Buyer counteroffer</option>
                  ) : (
                    <option value="supplier_offer">Supplier revised offer</option>
                  )}
                  <option value="note">Commercial note</option>
                </select>
              </Field>

              </>}
              <Field
                label={`Unit price (per ${unit})`}
                htmlFor="roundUnitPrice"
                required
              >
                <input
                  className="input"
                  id="roundUnitPrice"
                  name="unitPrice"
                  inputMode="decimal"
                  value={form.unitPrice}
                  onChange={(e) => update("unitPrice", e.target.value)}
                  required
                />
              </Field>
              <Field
                label="Freight (total)"
                htmlFor="roundTransport"
                hint="Total for order, not per unit."
              >
                <input
                  className="input"
                  id="roundTransport"
                  name="transport"
                  inputMode="decimal"
                  value={form.transport}
                  onChange={(e) => update("transport", e.target.value)}
                />
              </Field>
              <Field label="Packaging (total)" htmlFor="roundPackaging">
                <input
                  className="input"
                  id="roundPackaging"
                  name="packaging"
                  inputMode="decimal"
                  value={form.packaging}
                  onChange={(e) => update("packaging", e.target.value)}
                />
              </Field>
              <Field label="Other charges (total)" htmlFor="roundOther">
                <input
                  className="input"
                  id="roundOther"
                  name="other"
                  inputMode="decimal"
                  value={form.other}
                  onChange={(e) => update("other", e.target.value)}
                />
              </Field>
              <Field label="Delivery days" htmlFor="roundDeliveryDays">
                <input
                  className="input"
                  id="roundDeliveryDays"
                  name="deliveryDays"
                  inputMode="numeric"
                  value={form.deliveryDays}
                  onChange={(e) => update("deliveryDays", e.target.value)}
                />
              </Field>
              <Field label="Payment terms" htmlFor="roundPaymentTerms">
                <input
                  className="input"
                  id="roundPaymentTerms"
                  name="paymentTerms"
                  placeholder="30 days credit"
                  value={form.paymentTerms}
                  onChange={(e) => update("paymentTerms", e.target.value)}
                />
              </Field>
              <Field label="Credit days" htmlFor="roundCreditDays">
                <input
                  className="input"
                  id="roundCreditDays"
                  name="creditDays"
                  inputMode="numeric"
                  placeholder="30"
                  value={form.creditDays}
                  onChange={(e) => update("creditDays", e.target.value)}
                />
              </Field>
              <Field label="MOQ" htmlFor="roundMoq">
                <input
                  className="input"
                  id="roundMoq"
                  name="moq"
                  inputMode="numeric"
                  value={form.moq}
                  onChange={(e) => update("moq", e.target.value)}
                />
              </Field>
              <Field label="Quality / replacement terms" htmlFor="roundQualityTerms" full>
                <input
                  className="input"
                  id="roundQualityTerms"
                  name="qualityTerms"
                  placeholder="Free replacement of defective units within 7 days"
                  value={form.qualityTerms}
                  onChange={(e) => update("qualityTerms", e.target.value)}
                />
              </Field>
              <Field label="Rationale" htmlFor="roundRationale" full>
                <input
                  className="input"
                  id="roundRationale"
                  name="rationale"
                  placeholder="Freight waived in exchange for full quantity order"
                  value={form.rationale}
                  onChange={(e) => update("rationale", e.target.value)}
                />
              </Field>
              {!source && <Field
                label="Message (draft to send or received reply)"
                htmlFor="roundMessage"
                hint="Walk-away limit is never inserted into generated drafts."
                full
              >
                <textarea
                  className="textarea"
                  id="roundMessage"
                  name="message"
                  rows={5}
                  value={form.message}
                  onChange={(e) => update("message", e.target.value)}
                />
              </Field>}
            </div>

            {warning ? (
              <div className="card card-tight" role="status">
                <strong>Lower price, no landed savings</strong>
                <p>{warning}</p>
              </div>
            ) : null}
            {localAI && form.actor === "buyer" && form.kind === "counteroffer" ? (
              <div className="stack">
                <Field label="Reply language" htmlFor="replyLanguage">
                  <select id="replyLanguage" className="select" value={language}
                    onChange={e => { invalidateDraft(); setLanguage(e.target.value as ReplyLanguage); }}>
                    <option value="en">English</option><option value="hi">हिन्दी</option>
                    <option value="ml">മലയാളം</option><option value="ta">தமிழ்</option>
                  </select>
                </Field>
                <Field label="Negotiation priority" htmlFor="priority" hint={language === "en" ? "Only the priority goes to the local model. Commercial terms stay fixed." : "Uses a local template with your exact terms."}>
                  <select id="priority" className="select" value={priority}
                    onChange={(e) => { invalidateDraft(); setPriority(e.target.value as Priority); }}>
                    <option value="price">Lower unit price</option>
                    <option value="freight">Include freight</option>
                    <option value="delivery">Earlier delivery</option>
                    <option value="credit">Longer payment period</option>
                  </select>
                </Field>
                <div className="row">
                  <button className="btn btn-sm" type="button"
                    disabled={drafting || !preview || exceedsWalkAway}
                    onClick={() => draftMessage(true)}>
                    {drafting ? "Drafting…" : language === "en" ? "Draft with local AI" : "Draft in selected language"}
                  </button>
                  {language === "en" && <span className="meta">Qwen2.5 · On device</span>}
                </div>
                <p className="meta" role="status">{draftStatus}</p>
              </div>
            ) : null}
            <div className="row">
              {language === "en" && form.actor === "buyer" && form.kind === "counteroffer" ? (
                <button className="btn btn-ghost btn-sm" type="button"
                  disabled={drafting || !preview || exceedsWalkAway}
                  onClick={() => draftMessage(false)}>
                  {localAI ? "Use standard draft" : "Generate counteroffer draft"}
                </button>
              ) : null}
              {needsReview && <div role="status" className="stack-sm">
                Terms changed. Regenerate the message or check it against the new terms.
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setReviewMessage(false)}>I checked the message</button>
              </div>}
              {form.message && !needsReview && preview ? <CopyButton text={form.message} /> : null}
            </div>

            <div className="card card-tight" aria-live="polite">
              <div className="spread" style={{ marginBottom: "0.5rem" }}>
                <span className="eyebrow">What-if landed cost</span>
                {maxUnitPaise !== null && preview ? (
                  <Badge tone={exceedsWalkAway ? "outline" : "muted"}>
                    {exceedsWalkAway
                      ? `Exceeds walk-away (${formatINR(maxUnitPaise)})`
                      : `Within walk-away (${formatINR(maxUnitPaise)})`}
                  </Badge>
                ) : null}
              </div>
              {preview ? (
                <div className="grid-4">
                  <div>
                    <span className="meta">Landed total</span>
                    <div className="mono">{formatINR(preview.landedTotalPaise)}</div>
                  </div>
                  <div>
                    <span className="meta">Landed / {unit}</span>
                    <div className="mono">
                      <strong>{formatINR(preview.landedUnitPaise)}</strong>
                    </div>
                  </div>
                  <div>
                    <span className="meta">GST ({gstIncluded ? "incl." : "added"})</span>
                    <div className="mono">{formatINR(preview.gstPaise)}</div>
                  </div>
                  <div>
                    <span className="meta">{previewSavingsTotal < 0 ? "Above supplier offer" : "Below supplier offer"}</span>
                    <div className="mono">
                      {previewSavingsTotal >= 0
                        ? `${formatINR(previewSavingsTotal)} (${formatINR(previewSavingsUnit)}/${unit})`
                        : `+${formatINR(Math.abs(previewSavingsTotal))}`}
                    </div>
                  </div>
                </div>
              ) : (
                <p className="meta">Enter a positive unit price and valid non-negative charges.</p>
              )}
            </div>

            {!state.ok && state.error ? (
              <div className="form-error" role="alert">
                {state.error}
                {state.fieldErrors && <ul>{Object.entries(state.fieldErrors).map(([name, error]) =>
                  <li key={name}>{error}</li>)}</ul>}
              </div>
            ) : null}

            {source && <label className="row">
              <input type="checkbox" required name="reviewedReply" value="yes" checked={confirmed}
                onChange={event => setConfirmed(event.target.checked)} />
              I checked the supplier, order, price, charges, GST and delivery terms against this reply.
            </label>}
            <fieldset className="form-actions" disabled={needsReview || !preview || drafting || (!!source && !confirmed)}>
              <SubmitButton
                label={
                  source ? "Record linked supplier offer" : form.kind === "note" ? "Record commercial note" : form.actor === "buyer"
                    ? "Record buyer counteroffer"
                    : "Record supplier response"
                }
              />
            </fieldset>
          </form>
        </Card>
        </details>
      ) : null}
    </div>
  );
}
