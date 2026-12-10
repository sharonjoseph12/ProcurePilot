import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import { DEFAULT_DB_PATH } from "./index";
import { PG_TABLE_ORDER } from "./postgres-schema";

const BOOLEAN_COLUMNS: Record<string, Set<string>> = {
  organizations: new Set(["sso_enabled"]),
  quotes: new Set(["gst_included"]),
  negotiations: new Set(["current_gst_included"]),
  negotiation_rounds: new Set(["gst_included"]),
  purchase_orders: new Set(["gst_included"]),
  deliveries: new Set(["delay_reported"]),
};

function sqlLiteral(table: string, col: string, val: unknown): string {
  if (val === null || val === undefined) return "NULL";
  if (BOOLEAN_COLUMNS[table]?.has(col)) {
    return Number(val) ? "TRUE" : "FALSE";
  }
  if (typeof val === "number") {
    return Number.isFinite(val) ? String(val) : "NULL";
  }
  if (typeof val === "bigint") {
    return val.toString();
  }
  const textVal = String(val).replace(/'/g, "''");
  return `'${textVal}'`;
}

export function exportSqliteToPgSql(sqlite: Database.Database): {
  sql: string;
  tableCounts: Record<string, number>;
} {
  const existing = new Set(
    (
      sqlite
        .prepare("select name from sqlite_master where type = 'table'")
        .all() as Array<{ name: string }>
    ).map((r) => r.name),
  );

  const lines: string[] = [
    "-- ProcurePilot SQLite -> PostgreSQL deterministic data export",
    `-- Generated at ${new Date().toISOString()}`,
    "BEGIN;",
    "",
  ];
  const tableCounts: Record<string, number> = {};

  for (const table of PG_TABLE_ORDER) {
    if (!existing.has(table)) {
      tableCounts[table] = 0;
      continue;
    }
    const rows = sqlite
      .prepare(`SELECT * FROM "${table}"`)
      .all() as Array<Record<string, unknown>>;
    tableCounts[table] = rows.length;

    if (rows.length === 0) continue;

    lines.push(`-- Table: ${table} (${rows.length} rows)`);
    const cols = Object.keys(rows[0]!);
    const colList = cols.map((c) => `"${c}"`).join(", ");
    for (const row of rows) {
      const values = cols.map((col) => sqlLiteral(table, col, row[col])).join(", ");
      lines.push(
        `INSERT INTO "${table}" (${colList}) VALUES (${values}) ON CONFLICT DO NOTHING;`,
      );
    }
    lines.push("");
  }

  lines.push("COMMIT;");
  return { sql: lines.join("\n"), tableCounts };
}

function main() {
  const dbPath = process.env.DATABASE_PATH || DEFAULT_DB_PATH;
  const outPath = process.argv[2];

  const sqlite = new Database(dbPath, { readonly: true });
  try {
    const { sql, tableCounts } = exportSqliteToPgSql(sqlite);
    if (outPath) {
      const resolved = path.resolve(outPath);
      fs.mkdirSync(path.dirname(resolved), { recursive: true });
      fs.writeFileSync(resolved, sql, "utf8");
      console.log(JSON.stringify({ exportedTo: resolved, tableCounts }, null, 2));
    } else {
      process.stdout.write(sql);
    }
  } finally {
    sqlite.close();
  }
}

const isCli = process.argv[1]?.endsWith("pg-export.ts");
if (isCli) {
  main();
}
