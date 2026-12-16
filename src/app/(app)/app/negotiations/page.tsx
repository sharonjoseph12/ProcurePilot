import type { Metadata } from "next";
import Link from "next/link";
import { BuyingQueue } from "@/components/buying-queue";
import { EmptyState, PageHeader } from "@/components/ui";
import { todayIST } from "@/lib/format";
import { getNegotiations } from "@/lib/queries";
import { requireUser } from "@/lib/session";
import { buyingQueue } from "@/lib/buying-queue";

export const metadata: Metadata = { title: "Negotiations" };

export default async function NegotiationsPage({ searchParams }: {
  searchParams: Promise<{ view?: string | string[] }>;
}) {
  const user = await requireUser();
  const { view } = await searchParams;
  const today = todayIST();
  const rows = buyingQueue(getNegotiations(user.orgId), today);
  return (
    <div className="app-page">
      <PageHeader title="Negotiations" actions={rows.length ? (
        <Link className="btn btn-ghost" href="/app/requirements">View requirements</Link>
      ) : undefined} />
      {rows.length ? <BuyingQueue rows={rows} today={today} view={typeof view === "string" ? view : undefined} /> : (
        <EmptyState title="No negotiations started"
          description="Choose Negotiate on a supplier quote to start a round."
          action={<Link className="btn" href="/app/requirements">Go to requirements</Link>} />
      )}
    </div>
  );
}
