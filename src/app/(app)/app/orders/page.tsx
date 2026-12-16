import type { Metadata } from "next";
import Link from "next/link";
import {
  EmptyState,
  PageHeader,
  ViewLinks,
  PoStatusBadge,
  ReconciliationStatusBadge,
} from "@/components/ui";
import { formatDate, formatINR } from "@/lib/format";
import { getDeliveryQueue, getPurchaseOrders } from "@/lib/queries";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = { title: "Purchase orders" };

export default async function OrdersPage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string | string[] }>;
}) {
  const user = await requireUser();
  const orders = getPurchaseOrders(user.orgId);
  const queue = getDeliveryQueue(user.orgId);
  const { view } = await searchParams;
  const selected = view === "expected" || view === "delayed" || view === "discrepancies"
    ? view
    : "all";
  const visibleOrders = orders.filter((order) => {
    if (selected === "all") return true;
    if (selected === "discrepancies") return order.reconciliationStatus === "discrepancy_open";
    return queue.byOrder.get(order.id)?.status === selected;
  });
  const activeCount = orders.filter(
    (o) => o.status !== "completed" && o.status !== "cancelled",
  ).length;
  const openDiscrepancies = orders.filter(
    (o) => o.reconciliationStatus === "discrepancy_open",
  ).length;
  const completedCount = orders.filter((o) => o.status === "completed").length;

  const views = [
    { key: "all", label: "All orders", count: orders.length },
    { key: "expected", label: "Expected", count: queue.expected },
    { key: "delayed", label: "Delayed", count: queue.delayed },
    { key: "discrepancies", label: "Open discrepancies", count: openDiscrepancies },
  ];

  return (
    <div className="app-page">
      <PageHeader
        title="Purchase orders"
        description={orders.length ? `${activeCount} in progress · ${completedCount} completed` : undefined}
        actions={orders.length ? (
          <a className="btn btn-ghost" href="/api/orders/export">Export all orders (CSV)</a>
        ) : undefined}
      />

      {orders.length > 0 ? (
        <ViewLinks label="Filter orders" path="/app/orders" views={views} selected={selected} />
      ) : null}

      {orders.length === 0 ? (
        <EmptyState
          title="No purchase orders yet"
          description="Create an order from an approved negotiation."
          action={
            <Link className="btn" href="/app/negotiations">
              Go to negotiations
            </Link>
          }
        />
      ) : visibleOrders.length === 0 ? (
        <EmptyState
          title="No matching orders"
          description="Choose another filter or view all orders."
        />
      ) : (
        <div className="table-wrap">
          <table className="table record-table">
            <thead>
              <tr>
                <th>PO</th>
                <th>Supplier</th>
                <th>Ordered</th>
                <th>Received</th>
                <th>PO total</th>
                <th>Promised</th>
                <th>Status</th>
                <th>Reconciliation</th>
              </tr>
            </thead>
            <tbody>
              {visibleOrders.map((po) => {
                const delivery = queue.byOrder.get(po.id);
                return (
                  <tr key={po.id}>
                    <td data-label="PO">
                      <Link className="link" href={`/app/orders/${po.id}`}>
                        {po.poNumber}
                      </Link>
                      <div className="meta">{po.requirementTitle}</div>
                    </td>
                    <td data-label="Supplier">
                      <Link className="link" href={`/app/suppliers/${po.supplierId}`}>
                        {po.supplierName}
                      </Link>
                    </td>
                    <td data-label="Ordered" className="num">
                      {po.quantity.toLocaleString("en-IN")} {po.unit}
                    </td>
                    <td data-label="Received" className="num">
                      {(po.receivedQuantity ?? 0).toLocaleString("en-IN")} {po.unit}
                      {delivery ? (
                        <div className="meta">
                          {delivery.outstanding.toLocaleString("en-IN")} {po.unit} outstanding
                        </div>
                      ) : null}
                    </td>
                    <td data-label="PO total" className="num">{formatINR(po.totalPaise)}</td>
                    <td data-label="Promised" className="num">
                      {formatDate(po.promisedDeliveryDate)}
                      {delivery?.status === "delayed" ? (
                        <div>{delivery.reported ? "Delay reported" : "Overdue"}</div>
                      ) : null}
                    </td>
                    <td data-label="Status">
                      <PoStatusBadge status={po.status} />
                    </td>
                    <td data-label="Reconciliation">
                      {po.reconciliationStatus ? (
                        <ReconciliationStatusBadge status={po.reconciliationStatus} />
                      ) : (
                        "—"
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
