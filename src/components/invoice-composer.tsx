"use client";

import { useRef, useState, useTransition } from "react";
import { extractDocumentForInvoice } from "@/app/actions/integrations";
import { ActionForm } from "@/components/action-form";
import { Badge, Field } from "@/components/ui";
import type { ActionState } from "@/lib/action-state";
import { paiseToRupeeInput } from "@/lib/format";

type Props = {
  action: (previous: ActionState, formData: FormData) => Promise<ActionState>;
  poId: string;
  unit: string;
  today: string;
  defaults: {
    quantity: number;
    unitPrice: string;
    tax: string;
    extras: string;
  };
  llmConfigured: boolean;
  llmProvider: string | null;
};

export function InvoiceComposer({
  action,
  poId,
  unit,
  today,
  defaults,
  llmConfigured,
  llmProvider,
}: Props) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [isPending, startTransition] = useTransition();

  const [documentId, setDocumentId] = useState("");
  const [invoiceNumber, setInvoiceNumber] = useState("");
  const [invoiceDate, setInvoiceDate] = useState(today);
  const [invoicedQuantity, setInvoicedQuantity] = useState(String(defaults.quantity));
  const [invoicedUnitPrice, setInvoicedUnitPrice] = useState(defaults.unitPrice);
  const [invoicedTax, setInvoicedTax] = useState(defaults.tax);
  const [invoicedExtras, setInvoicedExtras] = useState(defaults.extras);
  const [notes, setNotes] = useState("");

  const [extractError, setExtractError] = useState("");
  const [extractSummary, setExtractSummary] = useState<{
    provider: string;
    status: string;
    warnings: string[];
    extractedText: string;
  } | null>(null);

  function handleExtract() {
    const file = fileRef.current?.files?.[0];
    if (!file) {
      setExtractError("Choose an invoice PDF or image file first.");
      return;
    }
    setExtractError("");

    const fd = new FormData();
    fd.set("poId", poId);
    fd.set("file", file);

    startTransition(async () => {
      const res = await extractDocumentForInvoice(fd);
      if (!res.ok) {
        setExtractError(res.error);
        return;
      }

      setDocumentId(res.documentId);
      if (res.fields.invoiceNumber) setInvoiceNumber(res.fields.invoiceNumber);
      if (res.fields.invoiceDate) setInvoiceDate(res.fields.invoiceDate);
      if (res.fields.invoicedQuantity !== null) {
        setInvoicedQuantity(String(res.fields.invoicedQuantity));
      }
      if (res.fields.invoicedUnitPaise !== null) {
        setInvoicedUnitPrice(paiseToRupeeInput(res.fields.invoicedUnitPaise));
      }
      setInvoicedTax(paiseToRupeeInput(res.fields.invoicedTaxPaise));
      setInvoicedExtras(paiseToRupeeInput(res.fields.invoicedExtrasPaise));
      setExtractSummary({
        provider: res.provider,
        status: res.status,
        warnings: res.warnings,
        extractedText: res.extractedText,
      });
    });
  }

  return (
    <div className="stack">
      <div className="card-muted stack-sm">
        <div className="spread">
          <span className="eyebrow">Extract from supplier invoice file</span>
          <Badge tone={llmConfigured ? "solid" : "outline"}>
            {llmConfigured ? `PDF + ${llmProvider}` : "PDF + local OCR"}
          </Badge>
        </div>
        <div className="row" style={{ flexWrap: "wrap" }}>
          <input
            ref={fileRef}
            className="input"
            type="file"
            name="invoiceFile"
            aria-label="Supplier invoice document"
            accept=".pdf,image/png,image/jpeg,image/webp"
            style={{ maxWidth: "22rem" }}
          />
          <button
            className="btn btn-ghost btn-sm"
            type="button"
            onClick={handleExtract}
            disabled={isPending}
          >
            {isPending ? "Extracting…" : "Upload & extract"}
          </button>
        </div>
        <p className="hint" style={{ margin: 0 }}>
          Files are staged for review. Local English OCR reads images and the first page of scanned PDFs. Verify totals before saving.
        </p>

        {extractError ? (
          <div className="form-error" role="alert">
            {extractError}
          </div>
        ) : null}

        {extractSummary ? (
          <div className="stack-sm">
            <div className="row">
              <Badge tone="outline">Provider: {extractSummary.provider === "local_ocr" ? "Local OCR" : extractSummary.provider}</Badge>
              <Badge tone={extractSummary.status === "extracted" ? "solid" : "muted"}>
                {extractSummary.status === "extracted" ? "Fields extracted" : "Needs manual review"}
              </Badge>
            </div>
            {extractSummary.warnings.length > 0 ? (
              <ul className="hint" style={{ margin: 0, paddingLeft: "1.1rem" }}>
                {extractSummary.warnings.map((w) => (
                  <li key={w}>{w}</li>
                ))}
              </ul>
            ) : null}
            {extractSummary.extractedText ? (
              <details className="disclosure">
                <summary>Extracted document text</summary>
                <pre
                  style={{
                    whiteSpace: "pre-wrap",
                    margin: 0,
                    fontSize: "0.78rem",
                    maxHeight: "12rem",
                    overflow: "auto",
                  }}
                >
                  {extractSummary.extractedText}
                </pre>
              </details>
            ) : null}
          </div>
        ) : null}
      </div>

      <ActionForm action={action} submitLabel="Save invoice">
        <input type="hidden" name="poId" value={poId} />
        <input type="hidden" name="documentId" value={documentId} />
        <div className="field-grid">
          <Field label="Invoice number" htmlFor="invoiceNumber" required>
            <input
              className="input"
              id="invoiceNumber"
              name="invoiceNumber"
              value={invoiceNumber}
              onChange={(e) => setInvoiceNumber(e.target.value)}
              placeholder="INV-2026-041"
              required
            />
          </Field>
          <Field label="Invoice date" htmlFor="invoiceDate" required>
            <input
              className="input"
              id="invoiceDate"
              name="invoiceDate"
              type="date"
              value={invoiceDate}
              onChange={(e) => setInvoiceDate(e.target.value)}
              required
            />
          </Field>
          <Field label={`Invoiced quantity (${unit})`} htmlFor="invoicedQuantity" required>
            <input
              className="input"
              id="invoicedQuantity"
              name="invoicedQuantity"
              inputMode="numeric"
              value={invoicedQuantity}
              onChange={(e) => setInvoicedQuantity(e.target.value)}
              required
            />
          </Field>
          <Field label="Invoiced unit price" htmlFor="invoicedUnitPrice" required>
            <input
              className="input"
              id="invoicedUnitPrice"
              name="invoicedUnitPrice"
              inputMode="decimal"
              value={invoicedUnitPrice}
              onChange={(e) => setInvoicedUnitPrice(e.target.value)}
              required
            />
          </Field>
          <Field label="Tax total" htmlFor="invoicedTax">
            <input
              className="input"
              id="invoicedTax"
              name="invoicedTax"
              inputMode="decimal"
              value={invoicedTax}
              onChange={(e) => setInvoicedTax(e.target.value)}
            />
          </Field>
          <Field label="Freight / extra charges" htmlFor="invoicedExtras">
            <input
              className="input"
              id="invoicedExtras"
              name="invoicedExtras"
              inputMode="decimal"
              value={invoicedExtras}
              onChange={(e) => setInvoicedExtras(e.target.value)}
            />
          </Field>
          <Field label="Invoice notes" htmlFor="invoiceNotes" full>
            <input
              className="input"
              id="invoiceNotes"
              name="notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </Field>
        </div>
      </ActionForm>
    </div>
  );
}
