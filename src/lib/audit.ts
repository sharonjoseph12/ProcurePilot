import { randomUUID } from "node:crypto";
import type { Db } from "./db";
import { auditLog } from "./db/schema";

type AuditWriter = Pick<Db, "insert">;

export function writeAudit(
  db: AuditWriter,
  entry: {
    orgId: string;
    userId: string;
    action: string;
    entityType: string;
    entityId: string;
    detail?: Record<string, unknown>;
  },
): void {
  db.insert(auditLog)
    .values({
      id: randomUUID(),
      orgId: entry.orgId,
      userId: entry.userId,
      action: entry.action,
      entityType: entry.entityType,
      entityId: entry.entityId,
      detail: JSON.stringify(entry.detail ?? {}),
      createdAt: new Date().toISOString(),
    })
    .run();
}
