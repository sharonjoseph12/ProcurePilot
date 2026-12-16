"use client";

import { FluidNav } from "./fluid-nav";
import { ChatImport } from "./chat-import";
import { VoiceInput } from "./voice-input";
import { useActionState, useRef, useState, useTransition } from "react";
import { extractDocumentForQuote } from "@/app/actions/integrations";
import { SubmitButton } from "@/components/action-form";
import { Badge, Field, WarningList } from "@/components/ui";
import { IDLE, type ActionState } from "@/lib/action-state";
import { formatINR, paiseToRupeeInput } from "@/lib/format";
import {
  computeLandedCost,
  parsePercentToBp,
  parseRupeesToPaise,
} from "@/lib/money";
import { parseQuote, type ParsedQuote } from "@/lib/quote-parser";

export function QuoteComposer({
  action,
  requirementId,
  quantity,
  unit,
  suppliers,
  voiceEnabled = false,
  llmConfigured = false,
  llmProvider = null,
}: {
  action: (state: ActionState, formData: FormData) => Promise<ActionState>;
  requirementId: string;
  quantity: number;
  unit: string;
  suppliers: Array<{ id: string; name: string }>;
  voiceEnabled?: boolean;
  llmConfigured?: boolean;
  llmProvider?: string | null;
}) {
  const [source, setSource] = useState("Message");
  const fileRef = useRef<HTMLInputElement>(null);
  const [extractPending, startExtractTransition] = useTransition();
  const [documentId, setDocumentId] = useState("");
  const [extractProvider, setExtractProvider] = useState<string | null>(null);
  const [form, setForm] = useState({
    supplierId: "",
    rawText: "",
    unitPrice: "",
    gstRate: "18",
    gstIncluded: false,
    transport: "",
    packaging: "",
    other: "",
    deliveryDays: "",
    paymentTerms: "",
    moq: "",
    validity: "",
    specsNote: "",
  });
  const [warnings, setWarnings] = useState<string[]>([]);
  const [state, formAction] = useActionState(action, IDLE);

  function update<K extends keyof typeof form>(key: K, value: (typeof form)[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  function applyParsed(parsed: ParsedQuote, text: string) {
    setForm({
      supplierId: "",
      rawText: text.slice(0, 5000),
      unitPrice: paiseToRupeeInput(parsed.unitPricePaise),
      gstRate: String(parsed.gstRateBp / 100),
      gstIncluded: parsed.gstIncluded,
      transport: parsed.transportPaise ? paiseToRupeeInput(parsed.transportPaise) : "",
      packaging: parsed.packagingPaise ? paiseToRupeeInput(parsed.packagingPaise) : "",
      other: parsed.otherPaise ? paiseToRupeeInput(parsed.otherPaise) : "",
      deliveryDays: parsed.deliveryDays ? String(parsed.deliveryDays) : "",
      paymentTerms: parsed.paymentTerms,
      moq: parsed.moq ? String(parsed.moq) : "",
      validity: parsed.validity ?? "",
      specsNote: parsed.specsNote,
    });
    setWarnings(text.length > 5000
      ? [...parsed.warnings, "Only the first 5,000 characters appear here. Review the source before saving."]
      : parsed.warnings);
  }

  function applyText(text: string) {
    setDocumentId("");
    setExtractProvider(null);
    setSource("Message");
    applyParsed(parseQuote(text, quantity), text);
  }

  function extract() {
    if (!form.rawText.trim()) {
      setWarnings(["Paste a supplier message or quote first."]);
      return;
    }
    applyParsed(parseQuote(form.rawText, quantity), form.rawText);
  }

  function extractFromFile() {
    const file = fileRef.current?.files?.[0];
    if (!file) {
      setWarnings(["Choose a quotation PDF or image file first."]);
      return;
    }
    const fd = new FormData();
    fd.set("requirementId", requirementId);
    // Associate the supplier only after the buyer reviews the document.
    fd.set("file", file);

    startExtractTransition(async () => {
      const res = await extractDocumentForQuote(fd);
      if (!res.ok) {
        setWarnings([res.error]);
        return;
      }
      setDocumentId(res.documentId);
      setExtractProvider(`${res.provider === "local_ocr" ? "Local OCR" : res.provider} (${res.status.replace("_", " ")})`);
      setSource("Message");
      applyParsed(res.fields, res.extractedText);
    });
  }

  const unitPaise = parseRupeesToPaise(form.unitPrice);
  const gstRateBp = parsePercentToBp(form.gstRate);
  let preview: ReturnType<typeof computeLandedCost> | null = null;
  if (unitPaise !== null && gstRateBp !== null && gstRateBp <= 2800) {
    try {
      preview = computeLandedCost({
        unitPricePaise: unitPaise,
        quantity,
        gstRateBp,
        gstIncluded: form.gstIncluded,
        transportPaise: parseRupeesToPaise(form.transport) ?? 0,
        packagingPaise: parseRupeesToPaise(form.packaging) ?? 0,
        otherPaise: parseRupeesToPaise(form.other) ?? 0,
      });
    } catch {
      preview = null;
    }
  }

  return (
    <form action={formAction} className="stack">
      <input type="hidden" name="requirementId" value={requirementId} />
      <input type="hidden" name="documentId" value={documentId} />

      <FluidNav label="Quote source" className="view-links">
        {["Message", "WhatsApp", "Document", ...(voiceEnabled ? ["Voice"] : [])].map(item =>
          <button key={item} type="button" disabled={extractPending} aria-current={source === item ? "page" : undefined}
            onClick={() => setSource(item)}>{item}</button>)}
      </FluidNav>
      {source === "WhatsApp" && <ChatImport onUse={applyText} />}
      {source === "Voice" && <VoiceInput onUse={applyText} />}
      {source === "Document" &&
      <div className="card-muted stack-sm">
        <div className="spread">
          <span className="eyebrow">Upload quotation PDF or image</span>
          <Badge tone={llmConfigured ? "solid" : "outline"}>
            {llmConfigured ? `PDF + ${llmProvider}` : "PDF + local OCR"}
          </Badge>
        </div>
        <div className="row" style={{ flexWrap: "wrap" }}>
          <input
            ref={fileRef}
            className="input"
            type="file"

            aria-label="Supplier quotation document"
            accept=".pdf,image/png,image/jpeg,image/webp"
            style={{ maxWidth: "22rem" }}
          />
          <button
            className="btn btn-ghost btn-sm"
            type="button"
            onClick={extractFromFile}
            disabled={extractPending}
          >
            {extractPending ? "Extracting…" : "Upload & extract"}
          </button>

        </div>
        <p className="meta">Local English OCR reads images and the first page of scanned PDFs. Check every figure.</p>
      </div>}

      <fieldset className="stack" disabled={extractPending}>
        {documentId && <div className="spread">
          <a className="link" href={`/api/documents/${documentId}`} target="_blank" rel="noreferrer">Review attached quote ↗</a>
          <span className="meta">{extractProvider}</span>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => {
            setDocumentId("");
            setExtractProvider(null);
          }}>Detach file</button>
        </div>}
        <div className="stack-sm">
          <label className="label" htmlFor="rawText">
            {documentId ? "Extracted quotation text" : "Paste the supplier message or quote"}
          </label>
          <textarea
            className="textarea"
            id="rawText"
            name="rawText"
            maxLength={5000}
            value={form.rawText}
            onChange={(event) => update("rawText", event.target.value)}
            placeholder="₹4,900 + ₹300 transportation. GST 5% extra. Delivery within 10 days. 30 days credit. MOQ 500."
            rows={3}
          />
          <div className="row">
            <button className="btn btn-ghost btn-sm" type="button" onClick={extract}>
              Extract fields
            </button>
            <span className="hint" style={{ marginTop: 0 }}>
              Extraction replaces the fields below. Choose the supplier and check the numbers.
            </span>
          </div>
          <WarningList items={warnings} />
        </div>

        <hr className="rule" />

        <div className="field-grid">
          <Field label="Supplier" htmlFor="supplierId" required full>
            <select
              className="select"
              id="supplierId"
              name="supplierId"
              value={form.supplierId}
              onChange={(event) => update("supplierId", event.target.value)}
              required
            >
              <option value="" disabled>Choose the supplier</option>
              {suppliers.map((supplier) => (
                <option key={supplier.id} value={supplier.id}>
                  {supplier.name}
                </option>
              ))}
            </select>
          </Field>
          <Field
            label="Unit price"
            htmlFor="unitPrice"
            hint={`Per ${unit}. Taxes and freight are handled separately.`}
            required
          >
            <input
              className="input"
              id="unitPrice"
              name="unitPrice"
              inputMode="decimal"
              value={form.unitPrice}
              onChange={(event) => update("unitPrice", event.target.value)}
              required
            />
          </Field>
          <Field label="GST rate (%)" htmlFor="gstRate">
            <input
              className="input"
              id="gstRate"
              name="gstRate"
              inputMode="decimal"
              value={form.gstRate}
              onChange={(event) => update("gstRate", event.target.value)}
            />
          </Field>
          <div className="field-full">
            <label className="checkbox">
              <input
                type="checkbox"
                name="gstIncluded"
                checked={form.gstIncluded}
                onChange={(event) => update("gstIncluded", event.target.checked)}
              />
              GST is already included in the unit price
            </label>
          </div>
          <Field
            label="Freight (total)"
            htmlFor="transport"
            hint="Total for this order, not per unit."
          >
            <input
              className="input"
              id="transport"
              name="transport"
              inputMode="decimal"
              value={form.transport}
              onChange={(event) => update("transport", event.target.value)}
            />
          </Field>
          <Field label="Packaging (total)" htmlFor="packaging">
            <input
              className="input"
              id="packaging"
              name="packaging"
              inputMode="decimal"
              value={form.packaging}
              onChange={(event) => update("packaging", event.target.value)}
            />
          </Field>
          <Field label="Other charges (total)" htmlFor="other">
            <input
              className="input"
              id="other"
              name="other"
              inputMode="decimal"
              value={form.other}
              onChange={(event) => update("other", event.target.value)}
            />
          </Field>
          <Field label="Delivery days" htmlFor="deliveryDays">
            <input
              className="input"
              id="deliveryDays"
              name="deliveryDays"
              inputMode="numeric"
              value={form.deliveryDays}
              onChange={(event) => update("deliveryDays", event.target.value)}
            />
          </Field>
          <Field label="Payment terms" htmlFor="paymentTerms">
            <input
              className="input"
              id="paymentTerms"
              name="paymentTerms"
              placeholder="30 days credit"
              value={form.paymentTerms}
              onChange={(event) => update("paymentTerms", event.target.value)}
            />
          </Field>
          <Field label="MOQ" htmlFor="moq">
            <input
              className="input"
              id="moq"
              name="moq"
              inputMode="numeric"
              value={form.moq}
              onChange={(event) => update("moq", event.target.value)}
            />
          </Field>
          <Field label="Quote valid until" htmlFor="validity">
            <input
              className="input"
              id="validity"
              name="validity"
              type="date"
              value={form.validity}
              onChange={(event) => update("validity", event.target.value)}
            />
          </Field>
          <Field
            label="Specification note"
            htmlFor="specsNote"
            hint="Any difference from the requirement, stated by the supplier."
            full
          >
            <input
              className="input"
              id="specsNote"
              name="specsNote"
              value={form.specsNote}
              onChange={(event) => update("specsNote", event.target.value)}
            />
          </Field>
        </div>

        <div className="card card-tight" aria-live="polite">
          <p className="eyebrow" style={{ marginBottom: "0.5rem" }}>
            Landed cost preview
          </p>
          {preview ? (
            <div className="grid-4">
              <div>
                <span className="meta">Goods</span>
                <div className="mono">{formatINR(preview.basePaise)}</div>
              </div>
              <div>
                <span className="meta">
                  GST {form.gstIncluded ? "(included)" : "(added)"}
                </span>
                <div className="mono">{formatINR(preview.gstPaise)}</div>
              </div>
              <div>
                <span className="meta">Landed total</span>
                <div className="mono">{formatINR(preview.landedTotalPaise)}</div>
              </div>
              <div>
                <span className="meta">Per {unit}</span>
                <div className="mono">
                  <strong>{formatINR(preview.landedUnitPaise)}</strong>
                </div>
              </div>
            </div>
          ) : (
            <p className="meta">Enter a valid unit price and GST rate to preview.</p>
          )}
        </div>

        {!state.ok && state.error ? (
          <div className="form-error" role="alert">
            {state.error}
            {Object.keys(state.fieldErrors).length > 0 ? (
              <ul>
                {Object.entries(state.fieldErrors).map(([field, message]) => (
                  <li key={field}>
                    <strong>{field}:</strong> {message}
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : null}

        <div className="form-actions">
          <SubmitButton label="Save quote" />
          <span className="hint" style={{ marginTop: 0 }}>
            Saving recalculates the landed total and adds it to price memory.
          </span>
        </div>
      </fieldset>
    </form>
  );
}
