import { ActionForm } from "@/components/action-form";
import { Field } from "@/components/ui";
import type { ActionState } from "@/lib/action-state";
import type { Supplier } from "@/lib/db/schema";

export function SupplierForm({
  action,
  supplier,
  submitLabel,
}: {
  action: (state: ActionState, formData: FormData) => Promise<ActionState>;
  supplier?: Supplier;
  submitLabel: string;
}) {
  return (
    <ActionForm action={action} submitLabel={submitLabel}>
      {supplier ? <input type="hidden" name="id" value={supplier.id} /> : null}
      <div className="field-grid">
        <Field label="Supplier name" htmlFor="name" required full>
          <input
            className="input"
            id="name"
            name="name"
            defaultValue={supplier?.name ?? ""}
            required
          />
        </Field>
        <Field label="Contact person" htmlFor="contactName">
          <input
            className="input"
            id="contactName"
            name="contactName"
            defaultValue={supplier?.contactName ?? ""}
          />
        </Field>
        <Field label="Phone" htmlFor="phone">
          <input
            className="input"
            id="phone"
            name="phone"
            type="tel"
            defaultValue={supplier?.phone ?? ""}
          />
        </Field>
        <Field label="Email" htmlFor="email">
          <input
            className="input"
            id="email"
            name="email"
            type="email"
            defaultValue={supplier?.email ?? ""}
          />
        </Field>
        <Field label="City" htmlFor="city">
          <input
            className="input"
            id="city"
            name="city"
            defaultValue={supplier?.city ?? ""}
          />
        </Field>
        <Field label="State" htmlFor="state">
          <input
            className="input"
            id="state"
            name="state"
            defaultValue={supplier?.state ?? ""}
          />
        </Field>
        <Field label="GSTIN" htmlFor="gstin" hint="15 characters, if available.">
          <input
            className="input"
            id="gstin"
            name="gstin"
            defaultValue={supplier?.gstin ?? ""}
            maxLength={15}
          />
        </Field>
        <Field
          label="Categories"
          htmlFor="categories"
          hint="Comma-separated, for example: cotton fabric, garments, packaging."
          full
        >
          <input
            className="input"
            id="categories"
            name="categories"
            defaultValue={supplier?.categories ?? ""}
          />
        </Field>
        <Field
          label="Verification"
          htmlFor="verification"
          hint="Verified means your business has checked the supplier. It is not a marketplace badge."
        >
          <select
            className="select"
            id="verification"
            name="verification"
            defaultValue={supplier?.verification ?? "unverified"}
          >
            <option value="unverified">Unverified</option>
            <option value="verified">Verified</option>
          </select>
        </Field>
        <Field label="Notes" htmlFor="notes" full>
          <textarea
            className="textarea"
            id="notes"
            name="notes"
            defaultValue={supplier?.notes ?? ""}
            rows={3}
          />
        </Field>
      </div>
    </ActionForm>
  );
}
