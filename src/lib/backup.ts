import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";

const CORE_TABLES = [
  "organizations",
  "users",
  "suppliers",
  "requirements",
  "quotes",
  "negotiations",
  "purchase_orders",
  "invoices",
  "reconciliations",
  "invitations",
  "audit_log",
  "outreach_follow_ups",
] as const;

export type BackupReport = {
  backupPath: string;
  byteSize: number;
  sha256: string;
  integrityOk: boolean;
  rowCounts: Record<string, number>;
  durationMs: number;
};

export type RestoreDrillReport = {
  ok: boolean;
  backupPath: string;
  restorePath: string;
  integrityOk: boolean;
  fkViolations: number;
  parityOk: boolean;
  sha256: string;
  rowCounts: Record<string, number>;
  durationMs: number;
};

function readIntegrityAndCounts(db: Database.Database): {
  integrityOk: boolean;
  fkViolations: number;
  rowCounts: Record<string, number>;
} {
  const integrityRow = db.pragma("integrity_check", { simple: true }) as string;
  const fkRows = db.pragma("foreign_key_check") as Array<unknown>;

  const existingTables = new Set(
    (
      db
        .prepare("select name from sqlite_master where type = 'table'")
        .all() as Array<{ name: string }>
    ).map((r) => r.name),
  );

  const rowCounts: Record<string, number> = {};
  for (const table of CORE_TABLES) {
    if (!existingTables.has(table)) {
      rowCounts[table] = 0;
      continue;
    }
    const row = db.prepare(`select count(*) as cnt from "${table}"`).get() as {
      cnt: number;
    };
    rowCounts[table] = row?.cnt ?? 0;
  }

  return {
    integrityOk: integrityRow === "ok",
    fkViolations: fkRows.length,
    rowCounts,
  };
}

function sha256File(filePath: string): { byteSize: number; sha256: string } {
  const hash = createHash("sha256");
  const chunk = Buffer.alloc(1024 * 1024);
  const file = fs.openSync(filePath, "r");
  let byteSize = 0;
  try {
    let read: number;
    while ((read = fs.readSync(file, chunk)) > 0) {
      hash.update(chunk.subarray(0, read));
      byteSize += read;
    }
    return { byteSize, sha256: hash.digest("hex") };
  } finally {
    fs.closeSync(file);
  }
}

export async function createSqliteBackup(
  sourceDbPath: string,
  outPath: string,
): Promise<BackupReport> {
  const started = Date.now();
  const resolvedSrc = path.resolve(sourceDbPath);
  const resolvedOut = path.resolve(outPath);

  if (!fs.existsSync(resolvedSrc)) {
    throw new Error(`Source SQLite database not found: ${resolvedSrc}`);
  }
  fs.mkdirSync(path.dirname(resolvedOut), { recursive: true });

  const source = new Database(resolvedSrc, { readonly: true });
  try {
    await source.backup(resolvedOut);
  } finally {
    source.close();
  }

  const backupDb = new Database(resolvedOut, { readonly: true });
  try {
    const { integrityOk, rowCounts } = readIntegrityAndCounts(backupDb);
    const { byteSize, sha256 } = sha256File(resolvedOut);
    return {
      backupPath: resolvedOut,
      byteSize,
      sha256,
      integrityOk,
      rowCounts,
      durationMs: Date.now() - started,
    };
  } finally {
    backupDb.close();
  }
}

export async function verifyBackupAndRestoreDrill(
  backupPath: string,
  restoreTargetPath: string,
): Promise<RestoreDrillReport> {
  const started = Date.now();
  const resolvedBackup = path.resolve(backupPath);
  const resolvedTarget = path.resolve(restoreTargetPath);

  if (!fs.existsSync(resolvedBackup)) {
    throw new Error(`Backup file not found: ${resolvedBackup}`);
  }
  fs.mkdirSync(path.dirname(resolvedTarget), { recursive: true });

  let sourceCounts: Record<string, number> = {};
  const backupDb = new Database(resolvedBackup, { readonly: true });
  try {
    const srcCheck = readIntegrityAndCounts(backupDb);
    if (!srcCheck.integrityOk || srcCheck.fkViolations > 0) {
      const { sha256 } = sha256File(resolvedBackup);
      return {
        ok: false,
        backupPath: resolvedBackup,
        restorePath: resolvedTarget,
        integrityOk: srcCheck.integrityOk,
        fkViolations: srcCheck.fkViolations,
        parityOk: false,
        sha256,
        rowCounts: srcCheck.rowCounts,
        durationMs: Date.now() - started,
      };
    }
    sourceCounts = srcCheck.rowCounts;
    await backupDb.backup(resolvedTarget);
  } finally {
    backupDb.close();
  }

  const restoredDb = new Database(resolvedTarget, { readonly: true });
  try {
    restoredDb.pragma("foreign_keys = ON");
    const targetCheck = readIntegrityAndCounts(restoredDb);
    const parityOk = CORE_TABLES.every(
      (table) => sourceCounts[table] === targetCheck.rowCounts[table],
    );
    const { sha256 } = sha256File(resolvedTarget);
    const ok = targetCheck.integrityOk && targetCheck.fkViolations === 0 && parityOk;
    return {
      ok,
      backupPath: resolvedBackup,
      restorePath: resolvedTarget,
      integrityOk: targetCheck.integrityOk,
      fkViolations: targetCheck.fkViolations,
      parityOk,
      sha256,
      rowCounts: targetCheck.rowCounts,
      durationMs: Date.now() - started,
    };
  } finally {
    restoredDb.close();
  }
}
