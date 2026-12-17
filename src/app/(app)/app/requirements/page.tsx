import Link from "next/link";
import { randomUUID } from "node:crypto";
import { redirect } from "next/navigation";
import { getSuppliers } from "@/lib/queries";
import { requireUser } from "@/lib/session";
import { gmailSession } from "@/lib/gmail";
import { whatsappConfig } from "@/lib/whatsapp";
import { requestPrice } from "@/app/actions/buying";
import { Card, PageHeader, Field } from "@/components/ui";
import { ActionForm } from "@/components/action-form";
import { ChannelPicker } from "@/components/channel-picker";

export default async function Requirement({ searchParams }: { searchParams: Promise<{supplier?: string}> }) {
  const user = await requireUser();
  if (user.role === "viewer") redirect("/app/inbox");
  const contacts = getSuppliers(user.orgId).filter(c => c.email || c.phone)
    .map(c => ({ id: c.id, name: c.name, email: c.email, phone: c.phone ?? "" }));
  if (!contacts.length) redirect("/app/suppliers");
  const { supplier } = await searchParams;
  const session = await gmailSession();
  const gmail = session?.connected?.email ?? null;
  const whatsapp = !!whatsappConfig();
  return <div className="app-page buying-page">
    <PageHeader title="New requirement" actions={<Link href="/app/suppliers" className="link">Add supplier</Link>} />
    {!gmail && !whatsapp ? <Card title="Connect a channel" description="The agent needs Gmail or WhatsApp to talk to suppliers.">
      {session ? <a href="/api/auth/gmail/start" className="btn">Connect Gmail</a> : <p>Gmail credentials are missing.</p>}
      <p className="meta">For WhatsApp, add the Meta keys described in Settings.</p>
    </Card> : <Card>
      <ActionForm action={requestPrice} submitLabel="Send requirement">
        <input type="hidden" name="id" value={randomUUID()} />
        <ChannelPicker contacts={contacts} initial={supplier} gmail={gmail} whatsapp={whatsapp} />
        <Field label="Material" htmlFor="material"><input className="input" id="material" name="material" maxLength={120} required /></Field>
        <div className="field-grid">
          <Field label="Pieces" htmlFor="quantity"><input className="input" id="quantity" name="quantity" type="number" min="1" max="500000" required /></Field>
          <Field label="MRP per piece (₹)" htmlFor="mrp"><input className="input" id="mrp" name="mrp" inputMode="decimal" required /></Field>
          <Field label="Maximum per piece (₹)" htmlFor="limit"><input className="input" id="limit" name="limit" inputMode="decimal" required /></Field>
        </div>
        <p className="meta">The agent negotiates up to twice, using MRP as your target. Your maximum stays private. You decide before payment.</p>
      </ActionForm>
    </Card>}
  </div>;
}
