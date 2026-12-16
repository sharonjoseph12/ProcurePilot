"use client";

import { useState } from "react";

type SupplierOption = { id: string; name: string; evidence: string };

export function OutreachSupplierField({ options }: { options: SupplierOption[] }) {
  const [selected, setSelected] = useState<string[]>([]);
  return (
    <fieldset className="supplier-picker">
      <legend>Suppliers</legend>
      <div className="supplier-options">
        {options.map(({ id, name, evidence }) => (
          <label key={id}>
            <input type="checkbox" name="supplierId" value={id}
              checked={selected.includes(id)}
              disabled={selected.length >= 25 && !selected.includes(id)}
              onChange={event => setSelected(event.target.checked
                ? [...selected, id] : selected.filter(value => value !== id))} />
            <span><strong>{name}</strong><span className="meta">{evidence}</span></span>
          </label>
        ))}
      </div>
      <p className="hint" aria-live="polite">{selected.length} of 25 selected. Each supplier gets a private draft. Review before sending.</p>
    </fieldset>
  );
}
