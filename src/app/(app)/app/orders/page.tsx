import type { Metadata } from "next";
import Link from "next/link";
import {
  EmptyState,
  PageHeader,
  PoStatusBadge,
  ReconciliationStatusBadge,
  Stat,
} from "@/components/ui";
import { formatDate, formatINR } from "@/lib/format";
import { getPurchaseOrders } from "@/lib/queries";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = { title: "Purchase orders" };

export default async function OrdersPage() {
  const user = await requireUser();
  const orders = getPurchaseOrders(user.orgId);
  const activeCount = orders.filter(
    (o) => o.status !== "completed" && o.status !== "cancelled",
  ).length;
  const openDiscrepancies = orders.filter(
    (o) => o.reconciliationStatus === "discrepancy_open",
  ).length;
  const completedCount = orders.filter((o) => o.status === "completed").length;

  return (
    <div className="app-page">
      <PageHeader
        eyebrow="Purchase lifecycle"
        title="Orders & reconciliation"
        description="Issued purchase orders, delivery receipts, quality inspections, invoices, and four-way discrepancies."
        actions={
          <div className="row">
            {orders.length > 0 ? (
              <a className="btn btn-ghost" href="/api/orders/export">
                Export CSV
              </a>
            ) : null}
            <Link className="btn btn-ghost" href="/app/negotiations">
              View negotiations
            </Link>
          </div>
        }
      />

      <section className="grid-4" aria-label="Purchase order summary">
        <Stat label="Purchase orders" value={orders.length} hint="All issued & draft POs" />
        <Stat label="In progress" value={activeCount} hint="Draft through partial receipt" />
        <Stat
          label="Open discrepancies"
          value={openDiscrepancies}
          hint="Four-way mismatches to resolve"
        />
        <Stat label="Completed" value={completedCount} hint="Closed into supplier memory" />
      </section>

      {orders.length === 0 ? (
        <EmptyState
          title="No purchase orders yet"
          description="Approve a negotiation agreement on a requirement or negotiation page, then generate a purchase order."
          action={
            <Link className="btn" href="/app/negotiations">
              Go to negotiations
            </Link>
          }
        />
      ) : (
        <div className="table-wrap">
          <table className="table">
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
              {orders.map((po) => (
                <tr key={po.id}>
                  <td>
                    <Link className="link" href={`/app/orders/${po.id}`}>
                      {po.poNumber}
                    </Link>
                    <div className="meta">{po.requirementTitle}</div>
                  </td>
                  <td>
                    <Link className="link" href={`/app/suppliers/${po.supplierId}`}>
                      {po.supplierName}
                    </Link>
                  </td>
                  <td className="num">
                    {po.quantity.toLocaleString("en-IN")} {po.unit}
                  </td>
                  <td className="num">
                    {(po.receivedQuantity ?? 0).toLocaleString("en-IN")} {po.unit}
                  </td>
                  <td className="num">{formatINR(po.totalPaise)}</td>
                  <td className="num">{formatDate(po.promisedDeliveryDate)}</td>
                  <td>
                    <PoStatusBadge status={po.status} />
                  </td>
                  <td>
                    {po.reconciliationStatus ? (
                      <ReconciliationStatusBadge status={po.reconciliationStatus} />
                    ) : (
                      "—"
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
