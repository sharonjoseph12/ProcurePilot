import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/session";
import { createRequirement } from "@/app/actions/requirements";
import { RequirementComposer } from "@/components/requirement-composer";
import { Card, PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "New requirement" };

export default async function NewRequirementPage() {
  const user = await requireUser();
  if (user.role === "viewer") redirect("/app/requirements");

  return (
    <div className="app-page">
      <PageHeader
        eyebrow="Requirement"
        title="What do you need to buy?"
        description="Write it naturally. Extract the details, correct anything that is wrong, then save."
        actions={
          <Link className="btn btn-ghost" href="/app/requirements">
            Back
          </Link>
        }
      />
      <Card>
        <RequirementComposer action={createRequirement} mode="create" />
      </Card>
    </div>
  );
}
