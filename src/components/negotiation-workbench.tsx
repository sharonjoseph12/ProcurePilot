"use client";

import { useActionState, useState } from "react";
import { SubmitButton } from "@/components/action-form";
import { CopyButton } from "@/components/copy-button";
import { Badge, Card, Field, SourceNote } from "@/components/ui";
import { IDLE, type ActionState } from "@/lib/action-state";
import { formatINR, paiseToRupeeInput } from "@/lib/format";
import { computeLandedCost, parseRupeesToPaise, type Paise } from "@/lib/money";
import {
  generateCounterofferMessage,
  parseCreditDays,
  type SimulatorScenario,
} from "@/lib/negotiation";

type Props = {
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
  initialLandedTotalPaise: Paise;
  initialLandedUnitPaise: Paise;
  current: {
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
  initialLandedTotalPaise,
  initialLandedUnitPaise,
  current,
  scenarios,
  canEdit,
}: Props) {
  const [form, setForm] = useState({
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
  });
  const [state, formAction] = useActionState(action, IDLE);

  function update<K extends keyof typeof form>(key: K, value: (typeof form)[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  function changeActor(actor: "buyer" | "supplier") {
    setForm((prev) => ({
      ...prev,
      actor,
      kind: actor === "buyer" ? "counteroffer" : "supplier_offer",
    }));
  }

  function loadScenario(scenario: SimulatorScenario) {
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

  function draftMessage() {
    const unitPaise = parseRupeesToPaise(form.unitPrice);
    if (!unitPaise || unitPaise <= 0) return;
    const delivery = /^\d+$/.test(form.deliveryDays.trim())
      ? Number(form.deliveryDays.trim())
      : null;
    const moq = /^\d+$/.test(form.moq.trim()) ? Number(form.moq.trim()) : null;
    const creditDays = /^\d+$/.test(form.creditDays.trim())
      ? Number(form.creditDays.trim())
      : parseCreditDays(form.paymentTerms);
    const msg = generateCounterofferMessage({
      supplierName,
      contactName,
      productName,
      quantity,
      unit,
      unitPricePaise: unitPaise,
      transportPaise: parseRupeesToPaise(form.transport) ?? 0,
      packagingPaise: parseRupeesToPaise(form.packaging) ?? 0,
      otherPaise: parseRupeesToPaise(form.other) ?? 0,
      deliveryDays: delivery,
      paymentTerms: form.paymentTerms.trim(),
      creditDays,
      moq,
      qualityTerms: form.qualityTerms.trim(),
    });
    update("message", msg);
  }

  const unitPaise = parseRupeesToPaise(form.unitPrice);
  const transportPaise = parseRupeesToPaise(form.transport) ?? 0;
  const packagingPaise = parseRupeesToPaise(form.packaging) ?? 0;
  const otherPaise = parseRupeesToPaise(form.other) ?? 0;

  let preview: ReturnType<typeof computeLandedCost> | null = null;
  if (unitPaise !== null && unitPaise > 0) {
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

  const previewSavingsTotal = preview
    ? initialLandedTotalPaise - preview.landedTotalPaise
    : 0;
  const previewSavingsUnit = preview
    ? initialLandedUnitPaise - preview.landedUnitPaise
    : 0;
  const exceedsWalkAway =
    preview !== null &&
    maxUnitPaise !== null &&
    preview.landedUnitPaise > maxUnitPaise;

  return (
    <div className="stack">
      <Card
        title="Negotiation simulator"
        description="Compare multi-variable trade-offs in integer paise before messaging the supplier."
      >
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
              {canEdit ? (
                <div>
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
          Scenarios compute exact landed cost across price, freight, and payment terms.
          Scenario acceptance probabilities are omitted until supported by a validated
          historical model.
        </SourceNote>
      </Card>

      {canEdit ? (
        <Card
          title="Record offer or counteroffer"
          description="What-if preview updates live. Recording appends an immutable round to the ledger."
        >
          <form action={formAction} className="stack">
            <input type="hidden" name="negotiationId" value={negotiationId} />

            <div className="field-grid">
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
                  <option value="counteroffer">Buyer counteroffer</option>
                  <option value="supplier_offer">Supplier revised offer</option>
                  <option value="note">Commercial note</option>
                </select>
              </Field>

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
              <Field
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
              </Field>
            </div>

            <div className="row">
              <button
                className="btn btn-ghost btn-sm"
                type="button"
                onClick={draftMessage}
              >
                Generate counteroffer draft
              </button>
              {form.message ? <CopyButton text={form.message} /> : null}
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
                    <span className="meta">Savings vs initial</span>
                    <div className="mono">
                      {previewSavingsTotal >= 0
                        ? `${formatINR(previewSavingsTotal)} (${formatINR(previewSavingsUnit)}/${unit})`
                        : `+${formatINR(Math.abs(previewSavingsTotal))}`}
                    </div>
                  </div>
                </div>
              ) : (
                <p className="meta">Enter a positive unit price to compute landed cost.</p>
              )}
            </div>

            {!state.ok && state.error ? (
              <div className="form-error" role="alert">
                {state.error}
              </div>
            ) : null}

            <div className="form-actions">
              <SubmitButton
                label={
                  form.actor === "buyer"
                    ? "Record buyer counteroffer"
                    : "Record supplier response"
                }
              />
            </div>
          </form>
        </Card>
      ) : null}
    </div>
  );
}
