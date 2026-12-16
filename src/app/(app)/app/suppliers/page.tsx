import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState, PageHeader, VerificationBadge } from "@/components/ui";
import { getSuppliers } from "@/lib/queries";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = { title: "Suppliers" };

export default async function SuppliersPage() {
  const user = await requireUser();
  const canWrite = user.role !== "viewer";
  const suppliers = getSuppliers(user.orgId);

  return (
    <div className="app-page">
      <PageHeader
        title="Suppliers"
        actions={canWrite && suppliers.length > 0 ? (
          <Link className="btn" href="/app/suppliers/new">
            Add supplier
          </Link>
        ) : undefined}
      />

      {suppliers.length === 0 ? (
        <EmptyState
          title="No suppliers yet"
          description={canWrite ? "Add the businesses you buy from. Start with a name and contact details." : "Workspace suppliers will appear here."}
          action={canWrite ? (
            <Link className="btn" href="/app/suppliers/new">
              Add your first supplier
            </Link>
          ) : undefined}
        />
      ) : (
        <div className="table-wrap">
          <table className="table record-table">
            <thead>
              <tr>
                <th>Supplier</th>
                <th>Categories</th>
                <th>Location</th>
                <th>Contact</th>
                <th>Verification</th>
              </tr>
            </thead>
            <tbody>
              {suppliers.map((supplier) => (
                <tr key={supplier.id}>
                  <td data-label="Supplier">
                    <Link className="link" href={`/app/suppliers/${supplier.id}`}>
                      {supplier.name}
                    </Link>
                    {supplier.contactName ? (
                      <div className="meta">{supplier.contactName}</div>
                    ) : null}
                  </td>
                  <td data-label="Categories">{supplier.categories || "—"}</td>
                  <td data-label="Location">
                    {[supplier.city, supplier.state].filter(Boolean).join(", ") || "—"}
                  </td>
                  <td data-label="Contact">
                    {supplier.phone ? <div className="num">{supplier.phone}</div> : null}
                    {supplier.email ? <div className="meta">{supplier.email}</div> : null}
                    {!supplier.phone && !supplier.email ? "—" : null}
                  </td>
                  <td data-label="Verification">
                    <VerificationBadge verification={supplier.verification} />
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
