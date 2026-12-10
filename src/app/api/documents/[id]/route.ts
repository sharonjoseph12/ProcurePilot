import fs from "node:fs";
import { ALLOWED_UPLOAD_MIMES, getUploadRootDir, MAX_UPLOAD_BYTES, sanitizeFileName } from "@/lib/document-extract";
import { getOriginalDocument } from "@/lib/queries";
import { getSessionUser } from "@/lib/session";
import { resolveStorageFile } from "@/lib/storage-path";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const headers = { "Cache-Control": "private, no-store" };
  const user = await getSessionUser();
  if (!user) return new Response(null, { status: 401, headers });

  const { id } = await params;
  const doc = getOriginalDocument(user.orgId, id);
  if (doc) {
    try {
      const filename = resolveStorageFile(getUploadRootDir(), doc.storagePath);
      const size = fs.statSync(filename).size;
      if (size === doc.byteSize && size > 0 && size <= MAX_UPLOAD_BYTES) {
        const bytes = fs.readFileSync(filename);
        return new Response(new Uint8Array(bytes), {
          headers: {
            ...headers,
            "Content-Disposition": `attachment; filename="${sanitizeFileName(doc.fileName)}"`,
            "Content-Type": ALLOWED_UPLOAD_MIMES.has(doc.mimeType)
              ? doc.mimeType
              : "application/octet-stream",
            "X-Content-Type-Options": "nosniff",
          },
        });
      }
    } catch {
      return new Response(null, { status: 404, headers });
    }
  }
  return new Response(null, { status: 404, headers });
}
