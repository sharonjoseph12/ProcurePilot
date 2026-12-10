import { randomUUID } from "node:crypto";
import { notifications, type NotificationKind } from "./db/schema";
import type { Db } from "./db";

type DbExecutor = Pick<Db, "insert">;

export function recordNotification(
  db: DbExecutor,
  input: {
    orgId: string;
    recipientRole?: "all" | "owner";
    kind: NotificationKind;
    title: string;
    body: string;
    linkUrl: string;
    entityType: string;
    entityId: string;
    dedupeKey?: string;
    refreshOnConflict?: boolean;
  },
): string {
  const id = randomUUID();
  const now = new Date().toISOString();

  if (input.dedupeKey && input.refreshOnConflict) {
    db.insert(notifications)
      .values({
        id,
        orgId: input.orgId,
        recipientRole: input.recipientRole ?? "all",
        kind: input.kind,
        title: input.title,
        body: input.body,
        linkUrl: input.linkUrl,
        entityType: input.entityType,
        entityId: input.entityId,
        dedupeKey: input.dedupeKey,
        readAt: null,
        createdAt: now,
      })
      .onConflictDoUpdate({
        target: [notifications.orgId, notifications.dedupeKey],
        set: {
          title: input.title,
          body: input.body,
          linkUrl: input.linkUrl,
          entityType: input.entityType,
          entityId: input.entityId,
          readAt: null,
          createdAt: now,
        },
      })
      .run();
    return id;
  }

  const query = db.insert(notifications).values({
    id,
    orgId: input.orgId,
    recipientRole: input.recipientRole ?? "all",
    kind: input.kind,
    title: input.title,
    body: input.body,
    linkUrl: input.linkUrl,
    entityType: input.entityType,
    entityId: input.entityId,
    dedupeKey: input.dedupeKey ?? null,
    readAt: null,
    createdAt: now,
  });

  if (input.dedupeKey) {
    query.onConflictDoNothing().run();
  } else {
    query.run();
  }

  return id;
}
