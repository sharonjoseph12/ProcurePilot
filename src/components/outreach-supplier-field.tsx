"use client";

import { useState } from "react";
import { Field } from "./ui";

type SupplierOption = { id: string; name: string; evidence: string };

export function OutreachSupplierField({ options }: { options: SupplierOption[] }) {
  const [supplierId, setSupplierId] = useState("");
  const selected = options.find((option) => option.id === supplierId);

  return (
    <Field label="Supplier" htmlFor="outreachSupplier" required>
      <select
        className="select"
        id="outreachSupplier"
        name="supplierId"
        value={selected?.id ?? ""}
        onChange={(event) => setSupplierId(event.target.value)}
        aria-describedby="outreachSupplierEvidence"
        required
      >
        <option value="" disabled>Choose a supplier</option>
        {options.map(({ id, name }) => (
          <option key={id} value={id}>{name}</option>
        ))}
      </select>
      <p className="hint" id="outreachSupplierEvidence" aria-live="polite">
        {selected?.evidence ?? "Suppliers with prior orders for this product or matching categories appear first."}
      </p>
    </Field>
  );
}
