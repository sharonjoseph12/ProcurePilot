import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import Database from "better-sqlite3";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createRecoveryPoint, restoreRecoveryPoint } from "@/lib/db/recovery";
import { createDb } from "@/lib/db";
import { documentUploads, organizations } from "@/lib/db/schema";
import { storeUploadFile } from "@/lib/document-extract";

let root: string;
let uploadRoot: string;
let database: string;
let source: ReturnType<typeof createDb>;
const now = "2026-12-06T11:00:00Z";
const content = Buffer.from("%PDF-1.4 sample original");

beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), "pp-recovery-"));
  uploadRoot = path.join(root, "live-uploads");
  database = path.join(root, "live.db");
  fs.mkdirSync(uploadRoot);
  source = createDb(database);
  vi.stubEnv("UPLOAD_DIR", uploadRoot);
  source.db.insert(organizations).values([
    { id: "org-1", name: "First", createdAt: now },
    { id: "org-2", name: "Second", createdAt: now },
  ]).run();
});

afterEach(() => {
  vi.unstubAllEnvs();
  source.sqlite.close();
  fs.rmSync(root, { recursive: true, force: true });
});

function addDocument(id: string, orgId = "org-1") {
  const file = storeUploadFile({ orgId, docId: id, fileName: "quote.pdf", buffer: content });
  source.db.insert(documentUploads).values({
    id, orgId, kind: "quote", fileName: "quote.pdf", mimeType: "application/pdf",
    byteSize: content.length, ...file, createdAt: now, updatedAt: now,
  }).run();
  return file;
}

describe("deployment recovery", () => {
  it("backs up committed references and restores originals under an isolated root", async () => {
    const first = addDocument("doc-1");
    const bundle = path.join(root, "bundle");
    const capture = createRecoveryPoint(database, uploadRoot, bundle);
    // This upload may land on either side of the SQLite snapshot boundary.
    addDocument("doc-2", "org-2");
    const manifest = await capture;
    expect(fs.readdirSync(bundle).sort()).toEqual(["manifest.json", "procurepilot.db", "uploads"]);
    expect(manifest.rowCounts).toMatchObject({ organizations: 2, deliveries: 0 });
    expect(manifest.rowCounts.document_uploads).toBe(manifest.documents.length);
    expect(manifest.documents.map((doc) => doc.id)).toContain("doc-1");

    const restored = await restoreRecoveryPoint(bundle, path.join(root, "restored"), database, uploadRoot);
    const restoredDb = new Database(restored.database, { readonly: true });
    try {
      const rows = restoredDb.prepare("SELECT storage_path FROM document_uploads").all() as { storage_path: string }[];
      expect(rows).toHaveLength(manifest.documents.length);
      for (const row of rows) {
        expect(row.storage_path.startsWith(restored.uploadRoot + path.sep)).toBe(true);
        expect(fs.readFileSync(row.storage_path)).toEqual(content);
      }
      expect(fs.readFileSync(first.storagePath)).toEqual(content);
    } finally {
      restoredDb.close();
    }
  });

  it("restores an empty upload set and refuses an existing or overlapping target", async () => {
    const bundle = path.join(root, "bundle");
    expect((await createRecoveryPoint(database, uploadRoot, bundle)).documents).toEqual([]);
    const restore = path.join(root, "restore");
    await restoreRecoveryPoint(bundle, restore, database, uploadRoot);
    await expect(restoreRecoveryPoint(bundle, restore, database, uploadRoot)).rejects.toThrow();
    await expect(restoreRecoveryPoint(bundle, path.join(uploadRoot, "nested"), database, uploadRoot))
      .rejects.toThrow("overlaps");
  });

  it("rejects damaged bundles and leaves the preceding verified point available", async () => {
    const doc = addDocument("doc-1");
    const good = path.join(root, "good");
    const broken = path.join(root, "broken");
    const manifest = await createRecoveryPoint(database, uploadRoot, good);
    await createRecoveryPoint(database, uploadRoot, broken);
    fs.writeFileSync(path.join(broken, "uploads", manifest.documents[0]!.relativePath), "tampered");
    const target = path.join(root, "target");
    await expect(restoreRecoveryPoint(broken, target, database, uploadRoot)).rejects.toThrow("Digest mismatch");
    expect(fs.existsSync(target)).toBe(false);
    fs.unlinkSync(doc.storagePath);
    await expect(createRecoveryPoint(database, uploadRoot, path.join(root, "next"))).rejects.toThrow("doc-1");
    expect((await restoreRecoveryPoint(good, target, database, uploadRoot)).documents).toBe(1);
  });
});
