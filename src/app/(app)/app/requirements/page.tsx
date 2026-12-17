import Link from "next/link";
import { randomUUID } from "node:crypto";
import { redirect } from "next/navigation";
import { getSuppliers } from "@/lib/queries";
import { requireUser } from "@/lib/session";
import { gmailSession } from "@/lib/gmail";
import { requestPrice } from "@/app/actions/buying";
import { Card, PageHeader, Field } from "@/components/ui";
import { ActionForm } from "@/components/action-form";

export default async function Requirement({ searchParams }: { searchParams: Promise<{supplier?: string}> }) {
  const user = await requireUser();
  if (user.role === "viewer") redirect("/app/inbox");
  const contacts = getSuppliers(user.orgId).filter(c => c.email);
  if (!contacts.length) redirect("/app/suppliers");
  const { supplier } = await searchParams;
  const session = await gmailSession();
  return <div className="app-page buying-page">
    <PageHeader title="New requirement" actions={<Link href="/app/suppliers" className="link">Add supplier</Link>} />
    {!session?.connected ? <Card title="Gmail access needed" description="Connect Gmail to send a request and receive replies.">
      {session ? <a href="/api/auth/gmail/start" className="btn">Connect Gmail</a> : <p>Gmail credentials are missing.</p>}
    </Card> : <Card>
      <ActionForm action={requestPrice} submitLabel="Send requirement">
        <input type="hidden" name="id" value={randomUUID()} />
        <Field label="Supplier" htmlFor="supplier"><select name="supplier" id="supplier" className="input" required defaultValue={supplier ?? (contacts.length === 1 ? contacts[0]!.id : "")}>
          <option value="">Choose a supplier</option>
          {contacts.map(c => <option key={c.id} value={c.id}>{c.name} · {c.email}</option>)}
        </select></Field>
        <Field label="Material" htmlFor="material"><input className="input" id="material" name="material" maxLength={120} required /></Field>
        <div className="field-grid">
          <Field label="Pieces" htmlFor="quantity"><input className="input" id="quantity" name="quantity" type="number" min="1" max="500000" required /></Field>
          <Field label="MRP per piece (₹)" htmlFor="mrp"><input className="input" id="mrp" name="mrp" inputMode="decimal" required /></Field>
          <Field label="Maximum per piece (₹)" htmlFor="limit"><input className="input" id="limit" name="limit" inputMode="decimal" required /></Field>
        </div>
        <p className="meta">From {session.connected.email}. We’ll email the supplier and negotiate up to twice, using MRP as your target. Your maximum stays private. You decide before payment.</p>
      </ActionForm>
    </Card>}
  </div>;
}
