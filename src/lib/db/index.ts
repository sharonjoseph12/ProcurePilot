import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import { drizzle, type BetterSQLite3Database } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import * as schema from "./schema";

export type Db = BetterSQLite3Database<typeof schema>;

export const DEFAULT_DB_PATH = path.join(process.cwd(), "data", "procurepilot.db");

/**
 * Opens a database, applies pragmas, and runs pending migrations.
 * Tests pass ":memory:" for an isolated database.
 */
export function createDb(filename: string, fileMustExist = false): { db: Db; sqlite: Database.Database } {
  if (filename !== ":memory:" && !fileMustExist) {
    fs.mkdirSync(path.dirname(filename), { recursive: true });
  }
  const sqlite = new Database(filename, { fileMustExist });
  sqlite.pragma("foreign_keys = ON");
  sqlite.pragma("busy_timeout = 5000");
  if (filename !== ":memory:") sqlite.pragma("journal_mode = WAL");

  const db = drizzle(sqlite, { schema });
  migrate(db, { migrationsFolder: path.join(process.cwd(), "drizzle") });
  return { db, sqlite };
}

// shortcut: one SQLite writer per process, move to PostgreSQL when running
// multiple instances or needing high write concurrency (Phase 5).
const globalForDb = globalThis as unknown as { __ppDb?: Db };

export function getDb(): Db {
  if (!globalForDb.__ppDb) {
    globalForDb.__ppDb = createDb(process.env.DATABASE_PATH || DEFAULT_DB_PATH, process.env.NODE_ENV === "production").db;
  }
  return globalForDb.__ppDb;
}
