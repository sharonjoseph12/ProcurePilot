import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { updateRequirement } from "@/app/actions/requirements";
import { RequirementComposer } from "@/components/requirement-composer";
import { Card, PageHeader } from "@/components/ui";
import { getRequirement, getQuotesForRequirement } from "@/lib/queries";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = { title: "Edit requirement" };

export default async function EditRequirementPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await requireUser();
  const { id } = await params;
  const requirement = getRequirement(user.orgId, id);
  if (!requirement) notFound();
  if (user.role === "viewer") redirect(`/app/requirements/${requirement.id}`);

  const quoted = getQuotesForRequirement(user.orgId, requirement.id).length > 0;

  return (
    <div className="app-page">
      <PageHeader
        eyebrow="Requirement"
        title="Edit requirement"
        description={quoted
          ? "Existing quotes use this product, quantity and unit. Start a new requirement to change them."
          : "Changing the product name changes the price-memory key used for future comparisons."}
        actions={
          <Link className="btn btn-ghost" href={`/app/requirements/${requirement.id}`}>
            Back to requirement
          </Link>
        }
      />
      <Card>
        <RequirementComposer
          action={updateRequirement}
          mode="edit"
          quoted={quoted}
          initial={{
            id: requirement.id,
            title: requirement.title,
            rawText: requirement.rawText,
            productName: requirement.productName,
            specs: requirement.specs,
            quantity: requirement.quantity,
            unit: requirement.unit,
            targetUnitPaise: requirement.targetUnitPaise,
            maxUnitPaise: requirement.maxUnitPaise,
            deliveryBy: requirement.deliveryBy,
            deliveryLocation: requirement.deliveryLocation,
            qualityNotes: requirement.qualityNotes,
          }}
        />
      </Card>
    </div>
  );
}
