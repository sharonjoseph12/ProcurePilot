import { Card, PageHeader } from "@/components/ui";
import { purchases } from "@/lib/buying-store";
import { requireUser } from "@/lib/session";
import { formatINR, formatDate } from "@/lib/format";

export default async function Orders() {
  const user = await requireUser();
  const orders = purchases(user.orgId).filter(r => r.data.phase === "placed");
  return <div className="app-page buying-page">
    <PageHeader title="Orders" />
    {!orders.length && <p>Orders appear here when you mark payment done in Inbox.</p>}
    {orders.map(({id, data, updatedAt}) => <Card key={id} title={data.material} description={data.supplier + " · " + formatDate(updatedAt)}>
      <p>{data.quantity} pieces × {formatINR(data.price!)} · {formatINR(data.quantity * data.price!)}</p>
      <strong>Payment done · Order placed</strong>
    </Card>)}
  </div>;
}
