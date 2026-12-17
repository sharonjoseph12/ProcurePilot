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
        <Field label="Email" htmlFor="email">
          <input
            className="input"
            id="email"
            name="email"
            type="email"
            defaultValue={supplier?.email ?? ""}
          />
        </Field>
        <Field label="WhatsApp number" htmlFor="phone" hint="With country code, e.g. +91 98450 12345">
          <input
            className="input"
            id="phone"
            name="phone"
            type="tel"
            inputMode="tel"
            defaultValue={supplier?.phone ? "+" + supplier.phone.replace(/^\+/, "") : ""}
          />
        </Field>
      </div>
    </ActionForm>
  );
}
