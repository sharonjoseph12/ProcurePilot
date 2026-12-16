"use client";

import { useActionState, useState } from "react";
import { SubmitButton } from "@/components/action-form";
import { Field, WarningList } from "@/components/ui";
import { IDLE, type ActionState } from "@/lib/action-state";
import { paiseToRupeeInput, todayIST } from "@/lib/format";
import { parseRequirement } from "@/lib/requirement-parser";

type SpeechResultEvent = {
  results: ArrayLike<ArrayLike<{ transcript: string }>>;
};

type SpeechRecognitionLike = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  start(): void;
  onresult: ((event: SpeechResultEvent) => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
};

type SpeechWindow = Window & {
  SpeechRecognition?: new () => SpeechRecognitionLike;
  webkitSpeechRecognition?: new () => SpeechRecognitionLike;
};

export type RequirementInitial = {
  id?: string;
  title: string;
  rawText: string;
  productName: string;
  specs: string;
  quantity: number;
  unit: string;
  targetUnitPaise: number | null;
  maxUnitPaise: number | null;
  deliveryBy: string | null;
  deliveryLocation: string;
  qualityNotes: string;
};

const UNITS = ["pcs", "kg", "t", "m", "box", "roll", "bag", "l", "set", "dozen"];

export function RequirementComposer({
  action,
  mode,
  initial,
  quoted = false,
}: {
  action: (state: ActionState, formData: FormData) => Promise<ActionState>;
  mode: "create" | "edit";
  initial?: RequirementInitial;
  quoted?: boolean;
}) {
  const [form, setForm] = useState({
    title: initial?.title ?? "",
    rawText: initial?.rawText ?? "",
    productName: initial?.productName ?? "",
    specs: initial?.specs ?? "",
    quantity: initial?.quantity ? String(initial.quantity) : "",
    unit: initial?.unit ?? "pcs",
    targetUnitPrice: paiseToRupeeInput(initial?.targetUnitPaise),
    maxUnitPrice: paiseToRupeeInput(initial?.maxUnitPaise),
    deliveryBy: initial?.deliveryBy ?? "",
    deliveryLocation: initial?.deliveryLocation ?? "",
    qualityNotes: initial?.qualityNotes ?? "",
  });
  const [warnings, setWarnings] = useState<string[]>([]);
  const [voiceError, setVoiceError] = useState("");
  const [listening, setListening] = useState(false);
  const [state, formAction] = useActionState(action, IDLE);

  function update<K extends keyof typeof form>(key: K, value: (typeof form)[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  function extract() {
    if (!form.rawText.trim()) {
      setWarnings(["Write or dictate a requirement first."]);
      return;
    }
    const parsed = parseRequirement(form.rawText, todayIST());
    setForm((current) => ({
      ...current,
      title: parsed.title || current.title,
      productName: quoted ? current.productName : parsed.productName || current.productName,
      specs: parsed.specs || current.specs,
      quantity: quoted ? current.quantity : parsed.quantity ? String(parsed.quantity) : current.quantity,
      unit: quoted ? current.unit : parsed.unit || current.unit,
      targetUnitPrice: parsed.targetUnitPaise
        ? paiseToRupeeInput(parsed.targetUnitPaise)
        : current.targetUnitPrice,
      deliveryBy: parsed.deliveryBy ?? current.deliveryBy,
      deliveryLocation: parsed.deliveryLocation || current.deliveryLocation,
      qualityNotes: parsed.qualityNotes || current.qualityNotes,
    }));
    setWarnings(parsed.warnings);
  }

  function dictate() {
    const speechWindow = window as SpeechWindow;
    const Recognition =
      speechWindow.SpeechRecognition ?? speechWindow.webkitSpeechRecognition;
    if (!Recognition) {
      setVoiceError("Voice input is not available in this browser. Type instead.");
      return;
    }

    const recognition = new Recognition();
    recognition.lang = "en-IN";
    recognition.interimResults = false;
    recognition.continuous = false;
    recognition.onresult = (event) => {
      const transcript = event.results[0]?.[0]?.transcript ?? "";
      if (transcript) {
        setForm((current) => ({
          ...current,
          rawText: current.rawText ? `${current.rawText} ${transcript}` : transcript,
        }));
      }
    };
    recognition.onend = () => setListening(false);
    recognition.onerror = () => {
      setListening(false);
      setVoiceError("Voice input stopped. You can type instead.");
    };
    recognition.start();
    setVoiceError("");
    setListening(true);
  }

  const unitOptions = UNITS.includes(form.unit) ? UNITS : [form.unit, ...UNITS];

  return (
    <form action={formAction} className="stack">
      {mode === "edit" && initial?.id ? (
        <input type="hidden" name="id" value={initial.id} />
      ) : null}

      <div className="stack-sm">
        <label className="label" htmlFor="rawText">
          Describe the requirement
        </label>
        <textarea
          className="textarea"
          id="rawText"
          name="rawText"
          value={form.rawText}
          onChange={(event) => update("rawText", event.target.value)}
          placeholder="I need 2,000 cotton T-shirts, 180 GSM, round neck, delivery within 15 days. Target ₹280 per piece."
          rows={4}
        />
        <div className="row">
          <button className="btn btn-ghost btn-sm" type="button" onClick={extract}>
            Extract details
          </button>
          <button
            className="btn btn-ghost btn-sm"
            type="button"
            onClick={dictate}
            disabled={listening}
          >
            {listening ? "Listening…" : "Dictate"}
          </button>
          <span className="hint" style={{ marginTop: 0 }}>
            Extraction runs in your browser. Always review before saving.
          </span>
        </div>
        {voiceError ? <p className="hint">{voiceError}</p> : null}
        <WarningList items={warnings} />
      </div>

      <hr className="rule" />

      <div className="field-grid">
        <Field label="Title" htmlFor="title" required>
          <input
            className="input"
            id="title"
            name="title"
            value={form.title}
            onChange={(event) => update("title", event.target.value)}
            required
          />
        </Field>
        <Field label="Product" htmlFor="productName" required>
          <input
            className="input"
            id="productName"
            name="productName"
            readOnly={quoted}
            value={form.productName}
            onChange={(event) => update("productName", event.target.value)}
            required
          />
        </Field>
        <Field
          label="Specifications"
          htmlFor="specs"
          hint="Grade, size, material, tolerance — whatever a supplier must match."
          full
        >
          <input
            className="input"
            id="specs"
            name="specs"
            value={form.specs}
            onChange={(event) => update("specs", event.target.value)}
          />
        </Field>
        <Field label="Quantity" htmlFor="quantity" required>
          <input
            className="input"
            id="quantity"
            name="quantity"
            readOnly={quoted}
            inputMode="numeric"
            value={form.quantity}
            onChange={(event) => update("quantity", event.target.value)}
            required
          />
        </Field>
        {quoted && <input type="hidden" name="unit" value={form.unit} />}
        <Field label="Unit" htmlFor="unit" required>
          <select
            className="select"
            id="unit"
            name="unit"
            disabled={quoted}
            value={form.unit}
            onChange={(event) => update("unit", event.target.value)}
          >
            {unitOptions.map((unit) => (
              <option key={unit} value={unit}>
                {unit}
              </option>
            ))}
          </select>
        </Field>
        <Field
          label="Target unit price"
          htmlFor="targetUnitPrice"
          hint="Optional. Never shown to suppliers."
        >
          <input
            className="input"
            id="targetUnitPrice"
            name="targetUnitPrice"
            inputMode="decimal"
            placeholder="280"
            value={form.targetUnitPrice}
            onChange={(event) => update("targetUnitPrice", event.target.value)}
          />
        </Field>
        <Field
          label="Maximum unit price"
          htmlFor="maxUnitPrice"
          hint="Optional walk-away limit enforced during negotiation and approval."
        >
          <input
            className="input"
            id="maxUnitPrice"
            name="maxUnitPrice"
            inputMode="decimal"
            value={form.maxUnitPrice}
            onChange={(event) => update("maxUnitPrice", event.target.value)}
          />
        </Field>
        <Field label="Required delivery" htmlFor="deliveryBy">
          <input
            className="input"
            id="deliveryBy"
            name="deliveryBy"
            type="date"
            value={form.deliveryBy}
            onChange={(event) => update("deliveryBy", event.target.value)}
          />
        </Field>
        <Field label="Delivery location" htmlFor="deliveryLocation">
          <input
            className="input"
            id="deliveryLocation"
            name="deliveryLocation"
            value={form.deliveryLocation}
            onChange={(event) => update("deliveryLocation", event.target.value)}
          />
        </Field>
        <Field
          label="Quality requirements"
          htmlFor="qualityNotes"
          hint="Inspection, certification, defect tolerance, or replacement terms."
          full
        >
          <textarea
            className="textarea"
            id="qualityNotes"
            name="qualityNotes"
            value={form.qualityNotes}
            onChange={(event) => update("qualityNotes", event.target.value)}
            rows={2}
          />
        </Field>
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
        <SubmitButton label={mode === "edit" ? "Save changes" : "Create requirement"} />
        <span className="hint" style={{ marginTop: 0 }}>
          Saving starts sourcing. You can add quotes immediately after.
        </span>
      </div>
    </form>
  );
}
