import fs from "node:fs";
import Database from "better-sqlite3";
import { sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { DEFAULT_DB_PATH, getDb } from "@/lib/db";
import { getUploadRootDir } from "@/lib/document-extract";

export const dynamic = "force-dynamic";

function checkStorage(): boolean {
  const filename = process.env.DATABASE_PATH || DEFAULT_DB_PATH;
  if (process.env.NODE_ENV === "test" && filename === ":memory:") {
    return getDb().get<{ quick_check: string }>(sql`PRAGMA quick_check`)?.quick_check === "ok";
  }
  const uploads = getUploadRootDir();
  if (!fs.statSync(uploads).isDirectory()) return false;
  fs.accessSync(uploads, fs.constants.R_OK | fs.constants.W_OK | fs.constants.X_OK);

  const db = new Database(filename, { readonly: true, fileMustExist: true });
  try {
    db.prepare("SELECT id FROM organizations LIMIT 1").get();
    db.prepare("SELECT id FROM document_uploads LIMIT 1").get();
    return db.pragma("quick_check", { simple: true }) === "ok";
  } finally {
    db.close();
  }
}

export async function GET() {
  const started = Date.now();
  try {
    const integrityOk = checkStorage();
    const latencyMs = Date.now() - started;

    return NextResponse.json(
      {
        status: integrityOk ? "ok" : "degraded",
        backend: "sqlite",
        postgresqlConfigured: Boolean(process.env.DATABASE_URL),
        integrityOk,
        latencyMs,
        uptimeSeconds: Math.round(process.uptime()),
        timestamp: new Date().toISOString(),
      },
      {
        status: integrityOk ? 200 : 503,
        headers: { "Cache-Control": "no-store" },
      },
    );
  } catch {
    return NextResponse.json(
      {
        status: "degraded",
        backend: "sqlite",
        integrityOk: false,
        latencyMs: Date.now() - started,
        error: "Storage check failed",
        timestamp: new Date().toISOString(),
      },
      {
        status: 503,
        headers: { "Cache-Control": "no-store" },
      },
    );
  }
}
