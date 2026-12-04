import type { Metadata } from "next";
import Link from "next/link";
import {
  EmptyState,
  NegotiationStatusBadge,
  PageHeader,
} from "@/components/ui";
import { formatDateTime, formatINR } from "@/lib/format";
import { getNegotiations } from "@/lib/queries";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = { title: "Negotiations" };

export default async function NegotiationsPage() {
  const user = await requireUser();
  const list = getNegotiations(user.orgId);

  return (
    <div className="app-page">
      <PageHeader
        eyebrow="Commercial terms"
        title="Negotiations"
        description="Supplier-specific strategies, multi-variable counteroffers, and policy-gated approvals."
        actions={
          <Link className="btn btn-ghost" href="/app/requirements">
            View requirements
          </Link>
        }
      />

      {list.length === 0 ? (
        <EmptyState
          title="No negotiations started"
          description="Open any requirement with recorded quotes and select Negotiate on a supplier quote to build a strategy and counteroffer."
          action={
            <Link className="btn" href="/app/requirements">
              Go to requirements
            </Link>
          }
        />
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Requirement</th>
                <th>Supplier</th>
                <th>Initial / unit</th>
                <th>Current / unit</th>
                <th>Change vs initial</th>
                <th>Rounds</th>
                <th>Status</th>
                <th>Updated</th>
              </tr>
            </thead>
            <tbody>
              {list.map((item) => {
                const changeTotal =
                  item.currentLandedTotalPaise - item.initialLandedTotalPaise;
                return (
                  <tr key={item.id}>
                    <td>
                      <Link className="link" href={`/app/negotiations/${item.id}`}>
                        {item.requirementTitle}
                      </Link>
                      <div className="meta">
                        {item.quantity.toLocaleString("en-IN")} {item.unit}
                      </div>
                    </td>
                    <td>
                      <Link className="link" href={`/app/suppliers/${item.supplierId}`}>
                        {item.supplierName}
                      </Link>
                    </td>
                    <td className="num">{formatINR(item.initialLandedUnitPaise)}</td>
                    <td className="num">
                      <strong>{formatINR(item.currentLandedUnitPaise)}</strong>
                    </td>
                    <td className="num">
                      {changeTotal > 0
                        ? `+${formatINR(changeTotal)}`
                        : changeTotal < 0
                          ? `−${formatINR(Math.abs(changeTotal))}`
                          : "—"}
                    </td>
                    <td className="num">{item.roundCount}</td>
                    <td>
                      <NegotiationStatusBadge status={item.status} />
                    </td>
                    <td className="num">{formatDateTime(item.updatedAt)}</td>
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
