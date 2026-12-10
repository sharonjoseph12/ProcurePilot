import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import Database from "better-sqlite3";
import { z } from "zod";
import { createSqliteBackup } from "../backup";
import { getUploadRootDir } from "../document-extract";
import { isWithin, resolveStorageFile } from "../storage-path";
import { DEFAULT_DB_PATH } from "./index";

const databaseName = "procurepilot.db";
const manifestName = "manifest.json";
const digest = z.string().regex(/^[a-f0-9]{64}$/);
const manifestSchema = z.object({
  version: z.literal(1),
  capturedAt: z.iso.datetime(),
  databaseSha256: digest,
  rowCounts: z.record(z.string(), z.number().int().nonnegative()),
  documents: z.array(z.object({
    id: z.string().min(1),
    orgId: z.string().min(1),
    relativePath: z.string().min(1),
    sha256: digest,
  })),
});
type Manifest = z.infer<typeof manifestSchema>;
type DocumentRow = {
  id: string;
  orgId: string;
  storagePath: string;
  sha256: string;
};

async function hashFile(filename: string): Promise<string> {
  const hash = createHash("sha256");
  for await (const bytes of fs.createReadStream(filename)) hash.update(bytes);
  return hash.digest("hex");
}

function inspectDatabase(filename: string) {
  const db = new Database(filename, { readonly: true, fileMustExist: true });
  try {
    if (db.pragma("integrity_check", { simple: true }) !== "ok" ||
        (db.pragma("foreign_key_check") as unknown[]).length > 0) {
      throw new Error("Database integrity or foreign-key verification failed");
    }
    const tables = db.prepare(
      "SELECT name FROM sqlite_schema WHERE type = 'table' AND name NOT GLOB 'sqlite_*' ORDER BY name",
    ).all() as { name: string }[];
    const rowCounts = Object.fromEntries(tables.map(({ name }) => {
      const row = db.prepare(`SELECT count(*) AS count FROM "${name.replaceAll('"', '""')}"`).get() as { count: number };
      return [name, row.count];
    }));
    const documents = db.prepare(
      "SELECT id, org_id AS orgId, storage_path AS storagePath, sha256 FROM document_uploads ORDER BY id",
    ).all() as DocumentRow[];
    return { rowCounts, documents };
  } finally {
    db.close();
  }
}

function physicalPath(filename: string): string {
  try {
    return fs.realpathSync(filename);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    const parent = path.dirname(filename);
    return path.join(physicalPath(parent), path.basename(filename));
  }
}

function isolatedTarget(target: string, protectedPaths: string[]): string {
  const destination = physicalPath(path.resolve(target));
  for (const protectedPath of protectedPaths) {
    const resolved = physicalPath(path.resolve(protectedPath));
    if (destination === resolved || isWithin(destination, resolved) || isWithin(resolved, destination)) {
      throw new Error("Target overlaps a source or configured live storage");
    }
  }
  // Reserve a fresh directory, including when two operators request the same target.
  fs.mkdirSync(destination, { mode: 0o700 });
  return destination;
}

async function copyVerified(source: string, target: string, sha256: string, component: string) {
  fs.mkdirSync(path.dirname(target), { recursive: true, mode: 0o700 });
  fs.copyFileSync(source, target, fs.constants.COPYFILE_EXCL);
  fs.chmodSync(target, 0o600);
  if (await hashFile(target) !== sha256) throw new Error(`Digest mismatch for ${component}`);
}

export async function createRecoveryPoint(sourceDb: string, uploadRoot: string, target: string) {
  const root = isolatedTarget(target, [sourceDb, uploadRoot]);
  const capturedAt = new Date().toISOString();
  try {
    const database = path.join(root, databaseName);
    await createSqliteBackup(sourceDb, database);
    // Keep the packaged database self-contained and avoid publishing WAL sidecars.
    const snapshot = new Database(database, { fileMustExist: true });
    try {
      if (snapshot.pragma("journal_mode = DELETE", { simple: true }) !== "delete") {
        throw new Error("Could not finalize the SQLite snapshot");
      }
    } finally {
      snapshot.close();
    }
    fs.chmodSync(database, 0o600);
    const { rowCounts, documents } = inspectDatabase(database);
    const copies: Manifest["documents"] = [];
    for (const doc of documents) {
      const relativePath = path.relative(path.resolve(uploadRoot), doc.storagePath);
      try {
        await copyVerified(
          resolveStorageFile(uploadRoot, doc.storagePath),
          path.join(root, "uploads", relativePath),
          doc.sha256,
          `document ${doc.id}`,
        );
      } catch (error) {
        throw new Error(`Could not package document ${doc.id}`, { cause: error });
      }
      copies.push({ id: doc.id, orgId: doc.orgId, relativePath, sha256: doc.sha256 });
    }
    fs.mkdirSync(path.join(root, "uploads"), { recursive: true, mode: 0o700 });
    const manifest = manifestSchema.parse({
      version: 1, capturedAt, databaseSha256: await hashFile(database), rowCounts, documents: copies,
    });
    fs.writeFileSync(path.join(root, manifestName), JSON.stringify(manifest, null, 2) + "\n", {
      flag: "wx", mode: 0o600,
    });
    return manifest;
  } catch (error) {
    fs.rmSync(root, { recursive: true, force: true });
    throw error;
  }
}

export async function restoreRecoveryPoint(
  bundle: string, target: string, liveDatabase: string, liveUploads: string,
) {
  const started = Date.now();
  const manifest = manifestSchema.parse(JSON.parse(
    fs.readFileSync(resolveStorageFile(bundle, path.join(bundle, manifestName)), "utf8"),
  ));
  const sourceDb = resolveStorageFile(bundle, path.join(bundle, databaseName));
  const sourceUploads = path.join(bundle, "uploads");
  if (!fs.lstatSync(sourceUploads).isDirectory()) throw new Error("Invalid upload directory in bundle");
  const root = isolatedTarget(target, [bundle, liveDatabase, liveUploads]);
  try {
    const database = path.join(root, databaseName);
    const uploadRoot = path.join(root, "uploads");
    fs.mkdirSync(uploadRoot, { mode: 0o700 });
    await copyVerified(sourceDb, database, manifest.databaseSha256, "database");
    const { rowCounts, documents } = inspectDatabase(database);
    if (Object.keys(rowCounts).length !== Object.keys(manifest.rowCounts).length ||
        Object.entries(rowCounts).some(([table, count]) => manifest.rowCounts[table] !== count)) {
      throw new Error("Database row counts differ from manifest");
    }
    const entries = new Map(manifest.documents.map((doc) => [doc.id, doc]));
    if (entries.size !== documents.length || entries.size !== manifest.documents.length) {
      throw new Error("Document references differ from manifest");
    }
    const rebased: Array<DocumentRow & { destination: string }> = [];
    for (const doc of documents) {
      const entry = entries.get(doc.id);
      if (!entry || entry.orgId !== doc.orgId || entry.sha256 !== doc.sha256 ||
          path.isAbsolute(entry.relativePath) ||
          path.normalize(entry.relativePath) !== entry.relativePath ||
          !doc.storagePath.endsWith(path.sep + entry.relativePath)) {
        throw new Error(`Manifest does not match document ${doc.id}`);
      }
      const source = resolveStorageFile(sourceUploads, path.resolve(sourceUploads, entry.relativePath));
      const destination = path.join(uploadRoot, entry.relativePath);
      await copyVerified(source, destination, doc.sha256, `document ${doc.id}`);
      rebased.push({ ...doc, destination });
    }
    const db = new Database(database, { fileMustExist: true });
    try {
      const update = db.prepare(
        "UPDATE document_uploads SET storage_path = ? WHERE org_id = ? AND id = ?",
      );
      db.transaction(() => {
        for (const doc of rebased) update.run(doc.destination, doc.orgId, doc.id);
      })();
    } finally {
      db.close();
    }
    return { database, uploadRoot, rowCounts, documents: documents.length, elapsedMs: Date.now() - started };
  } catch (error) {
    fs.rmSync(root, { recursive: true, force: true });
    throw error;
  }
}

async function main() {
  const [command, source, target, extra] = process.argv.slice(2);
  const liveDatabase = process.env.DATABASE_PATH || DEFAULT_DB_PATH;
  const liveUploads = getUploadRootDir();
  if (command === "create" && source && !target) {
    const manifest = await createRecoveryPoint(liveDatabase, liveUploads, source);
    console.log(JSON.stringify({ capturedAt: manifest.capturedAt, documents: manifest.documents.length }));
  } else if (command === "restore" && source && target && !extra) {
    console.log(JSON.stringify(await restoreRecoveryPoint(source, target, liveDatabase, liveUploads)));
  } else {
    throw new Error("Usage: db:recovery create <new-staging-dir> | restore <bundle> <new-restore-dir>");
  }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : "Recovery operation failed");
    process.exitCode = 1;
  });
}
