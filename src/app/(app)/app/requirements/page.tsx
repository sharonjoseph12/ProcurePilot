import type { Metadata } from "next";
import Link from "next/link";
import {
  EmptyState,
  PageHeader,
  StatusBadge,
} from "@/components/ui";
import { formatDate, formatINR } from "@/lib/format";
import { getRequirements } from "@/lib/queries";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = { title: "Requirements" };

export default async function RequirementsPage() {
  const user = await requireUser();
  const canWrite = user.role !== "viewer";
  const requirements = getRequirements(user.orgId);

  return (
    <div className="app-page">
      <PageHeader
        eyebrow="Procurement"
        title="Requirements"
        description="Every purchase need, its specifications, and the quotes attached to it."
        actions={canWrite ? (
          <Link className="btn" href="/app/requirements/new">
            New requirement
          </Link>
        ) : undefined}
      />

      {requirements.length === 0 ? (
        <EmptyState
          title="No requirements yet"
          description={canWrite ? "Start with a sentence. Review the extracted quantity, target price, specifications, and delivery date." : "Purchase requirements will appear here."}
          action={canWrite ? (
            <Link className="btn" href="/app/requirements/new">
              Describe a requirement
            </Link>
          ) : undefined}
        />
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Requirement</th>
                <th>Quantity</th>
                <th>Target</th>
                <th>Delivery</th>
                <th>Quotes</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {requirements.map((requirement) => (
                <tr key={requirement.id}>
                  <td>
                    <Link className="link" href={`/app/requirements/${requirement.id}`}>
                      {requirement.title}
                    </Link>
                    <div className="meta">
                      {requirement.productName}
                      {requirement.specs ? ` · ${requirement.specs}` : ""}
                    </div>
                  </td>
                  <td className="num">
                    {requirement.quantity.toLocaleString("en-IN")} {requirement.unit}
                  </td>
                  <td className="num">
                    {requirement.targetUnitPaise
                      ? formatINR(requirement.targetUnitPaise)
                      : "—"}
                  </td>
                  <td className="num">{formatDate(requirement.deliveryBy)}</td>
                  <td className="num">{requirement.quoteCount}</td>
                  <td>
                    <StatusBadge status={requirement.status} />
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
