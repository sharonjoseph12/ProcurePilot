import { NextRequest, NextResponse } from "next/server";
import { writeAudit } from "@/lib/audit";
import { buildPurchaseOrdersCsv } from "@/lib/csv";
import { getDb } from "@/lib/db";
import { todayIST } from "@/lib/format";
import { getPurchaseOrders } from "@/lib/queries";
import { getSessionUser } from "@/lib/session";
import { PO_STATUS_LABELS } from "@/lib/status";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  const statusParam = request.nextUrl.searchParams.get("status")?.trim() || "";
  if (statusParam && !(statusParam in PO_STATUS_LABELS)) {
    return NextResponse.json({ error: "Invalid PO status filter" }, { status: 400 });
  }

  const allOrders = getPurchaseOrders(user.orgId);
  const filtered = statusParam
    ? allOrders.filter((po) => po.status === statusParam)
    : allOrders;

  const csv = buildPurchaseOrdersCsv(filtered);

  writeAudit(getDb(), {
    orgId: user.orgId,
    userId: user.id,
    action: "po.export_csv",
    entityType: "purchase_order",
    entityId: user.orgId,
    detail: { count: filtered.length, statusFilter: statusParam || "all" },
  });

  const dateTag = todayIST();
  return new NextResponse(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="procurepilot-orders-${dateTag}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
