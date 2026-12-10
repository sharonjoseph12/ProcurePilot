import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/session";
import { createSupplier } from "@/app/actions/suppliers";
import { SupplierForm } from "@/components/supplier-form";
import { Card, PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Add supplier" };

export default async function NewSupplierPage() {
  const user = await requireUser();
  if (user.role === "viewer") redirect("/app/suppliers");

  return (
    <div className="app-page">
      <PageHeader
        eyebrow="Supplier directory"
        title="Add a supplier"
        description="Record who you buy from and how to reach them. Quotes and outreach will link here."
        actions={
          <Link className="btn btn-ghost" href="/app/suppliers">
            Back
          </Link>
        }
      />
      <Card>
        <SupplierForm action={createSupplier} submitLabel="Add supplier" />
      </Card>
    </div>
  );
}
