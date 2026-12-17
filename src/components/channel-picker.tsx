"use client";

import { useState } from "react";

type Contact = { id: string; name: string; email: string; phone: string };

// Supplier + mode of communication. Only channels that are set up, and that
// this supplier can be reached on, can be chosen.
export function ChannelPicker({ contacts, initial, gmail, whatsapp }: {
  contacts: Contact[]; initial?: string; gmail: string | null; whatsapp: boolean;
}) {
  const [supplierId, setSupplierId] = useState(initial ?? (contacts.length === 1 ? contacts[0]!.id : ""));
  const supplier = contacts.find(c => c.id === supplierId);
  const canWa = whatsapp && !!supplier?.phone;
  const canMail = !!gmail && !!supplier?.email;
  const [picked, setPicked] = useState<"whatsapp" | "email" | null>(null);
  const channel = picked === "whatsapp" && canWa ? "whatsapp" : picked === "email" && canMail ? "email" : canWa ? "whatsapp" : canMail ? "email" : null;

  return <>
    <div>
      <label className="label" htmlFor="supplier">Supplier</label>
      <select name="supplier" id="supplier" className="input" required value={supplierId} onChange={e => setSupplierId(e.target.value)}>
        <option value="">Choose a supplier</option>
        {contacts.map(c => <option key={c.id} value={c.id}>{c.name}{c.phone ? " · WhatsApp" : ""}{c.email ? " · Email" : ""}</option>)}
      </select>
    </div>
    <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
      <legend className="label">Talk to the supplier on</legend>
      <div className="channel-choice">
        <label><input type="radio" name="channel" value="whatsapp" checked={channel === "whatsapp"} disabled={!canWa}
          onChange={() => setPicked("whatsapp")} /> WhatsApp</label>
        <label><input type="radio" name="channel" value="email" checked={channel === "email"} disabled={!canMail}
          onChange={() => setPicked("email")} /> Gmail</label>
      </div>
      <p className="meta">
        {!supplier ? "Choose a supplier to see how you can reach them."
          : channel === "whatsapp" ? `The agent messages +${supplier.phone} from your WhatsApp business number and replies there in real time.`
          : channel === "email" ? `The agent emails ${supplier.email} from ${gmail} and replies in the same thread.`
          : !whatsapp && !gmail ? "Connect Gmail or set up WhatsApp first."
          : `${supplier.name} has no ${whatsapp ? "WhatsApp number" : ""}${whatsapp && gmail ? " or " : ""}${gmail ? "email" : ""} yet. Add one on the Suppliers page.`}
      </p>
    </fieldset>
  </>;
}
