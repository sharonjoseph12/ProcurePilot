import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { updateSupplier } from "@/app/actions/suppliers";
import { SupplierForm } from "@/components/supplier-form";
import { Card, PageHeader } from "@/components/ui";
import { getSupplier } from "@/lib/queries";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = { title: "Edit supplier" };

export default async function EditSupplierPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await requireUser();
  const { id } = await params;
  const supplier = getSupplier(user.orgId, id);
  if (!supplier) notFound();
  if (user.role === "viewer") redirect(`/app/suppliers/${supplier.id}`);

  return (
    <div className="app-page">
      <PageHeader
        eyebrow="Supplier directory"
        title="Edit supplier"
        description="Keep contact details and verification current. Existing quotes keep their own record."
        actions={
          <Link className="btn btn-ghost" href={`/app/suppliers/${supplier.id}`}>
            Back to supplier
          </Link>
        }
      />
      <Card>
        <SupplierForm
          action={updateSupplier}
          supplier={supplier}
          submitLabel="Save changes"
        />
      </Card>
    </div>
  );
}
