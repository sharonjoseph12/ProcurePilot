import { randomUUID } from "node:crypto";
import { getDb } from "./db";
import { systemEvents, type SystemEventLevel } from "./db/schema";

const SECRET_KEY_RE = /(password|secret|token|apikey|api_key|authorization)/i;

export function scrubSecrets(input: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(input)) {
    if (SECRET_KEY_RE.test(k)) {
      out[k] = "[redacted]";
    } else if (v && typeof v === "object" && !Array.isArray(v)) {
      out[k] = scrubSecrets(v as Record<string, unknown>);
    } else {
      out[k] = v;
    }
  }
  return out;
}

export function getOidcEnvStatus(): {
  configured: boolean;
  issuerUrl: string | null;
  clientIdConfigured: boolean;
} {
  const issuer = process.env.OIDC_ISSUER_URL?.trim() || "";
  const clientId = process.env.OIDC_CLIENT_ID?.trim() || "";
  return {
    configured: Boolean(issuer && clientId),
    issuerUrl: issuer || null,
    clientIdConfigured: Boolean(clientId),
  };
}

export function logSystemEvent(input: {
  orgId?: string | null;
  level?: SystemEventLevel;
  event: string;
  requestId?: string;
  entityType?: string;
  entityId?: string;
  durationMs?: number;
  message: string;
  detail?: Record<string, unknown>;
}): void {
  const level = input.level ?? "info";
  const requestId = input.requestId || randomUUID();
  const createdAt = new Date().toISOString();
  const safeDetail = input.detail ? scrubSecrets(input.detail) : {};

  if (process.env.NODE_ENV !== "test") {
    const line = JSON.stringify({
      ts: createdAt,
      level,
      event: input.event,
      requestId,
      orgId: input.orgId ?? undefined,
      durationMs: input.durationMs,
      message: input.message,
      ...safeDetail,
    });
    if (level === "error") console.error(line);
    else if (level === "warn") console.warn(line);
    else console.info(line);
  }

  try {
    getDb()
      .insert(systemEvents)
      .values({
        id: randomUUID(),
        orgId: input.orgId ?? null,
        level,
        event: input.event,
        requestId,
        entityType: input.entityType ?? "",
        entityId: input.entityId ?? "",
        durationMs: input.durationMs ?? null,
        message: input.message.slice(0, 500),
        detail: JSON.stringify(safeDetail),
        createdAt,
      })
      .run();
  } catch {
    // Telemetry persistence must never mask the primary application operation.
  }
}
