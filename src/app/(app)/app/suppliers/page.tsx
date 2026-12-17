import Link from "next/link";
import { ActionForm } from "@/components/action-form";
import { Card, Field, PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/session";
import { getSuppliers } from "@/lib/queries";
import { addContact } from "@/app/actions/buying";

export default async function Suppliers() {
  const user = await requireUser();
  const contacts = getSuppliers(user.orgId);
  const buyer = user.role !== "viewer";
  return <div className="app-page buying-page">
    <PageHeader title="Suppliers" />
    {buyer && <Card title="Add supplier" description="Add an email, a WhatsApp number, or both. You choose which to use for each requirement.">
      <ActionForm action={addContact} submitLabel="Add supplier">
        <Field label="Supplier name" htmlFor="name"><input name="name" id="name" className="input" required maxLength={100} /></Field>
        <div className="field-grid">
          <Field label="Email" htmlFor="email"><input name="email" id="email" type="email" className="input" /></Field>
          <Field label="WhatsApp number" htmlFor="phone" hint="With country code, e.g. +91 98450 12345">
            <input name="phone" id="phone" type="tel" inputMode="tel" className="input" autoComplete="tel" /></Field>
        </div>
      </ActionForm>
    </Card>}
    {!!contacts.length && <Card><div className="stack">
      {contacts.map(s => <div key={s.id} className="spread">
        <div><strong>{s.name}</strong>
          <p className="meta">{[s.email, s.phone && "WhatsApp +" + s.phone].filter(Boolean).join(" · ") || "Add an email or WhatsApp number to request prices"}</p></div>
        {buyer && <div className="row"><Link className="link" href={`/app/suppliers/${s.id}/edit`}>Edit</Link>
          {(s.email || s.phone) && <Link className="btn btn-sm" href={`/app/requirements?supplier=${s.id}`}>New requirement</Link>}</div>}
      </div>)}
    </div></Card>}
  </div>;
}
