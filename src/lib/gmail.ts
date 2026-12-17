import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { getActiveSessionTokenHash, getSessionUser } from "./session";

export const scope = "https://www.googleapis.com/auth/gmail.readonly https://www.googleapis.com/auth/gmail.send";
export const settings = "/app/settings?view=integrations";
export const flowCookie = "pp_google_flow";
export const accessCookie = "pp_gmail";
export function gmailConfig() {
  const { GOOGLE_CLIENT_ID: client_id, GOOGLE_CLIENT_SECRET: client_secret, GOOGLE_REDIRECT_URI: redirect_uri } = process.env;
  if (!client_id || !client_secret || !redirect_uri) return null;
  try {
    const url = new URL(redirect_uri);
    if (redirect_uri !== url.origin + "/api/auth/gmail/callback" ||
        (url.protocol !== "https:" && url.origin !== "http://localhost:3000")) return null;
    return { client_id, client_secret, redirect_uri, origin: url.origin };
  } catch { return null; }
}

export function seal(data: object, key: Buffer, purpose: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(Buffer.from(purpose));
  const body = Buffer.concat([cipher.update(JSON.stringify(data)), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]).toString("base64url");
}

export function unseal(value: string, key: Buffer, purpose: string): Record<string, unknown> | null {
  try {
    const raw = Buffer.from(value, "base64url");
    const cipher = createDecipheriv("aes-256-gcm", key, raw.subarray(0, 12));
    cipher.setAAD(Buffer.from(purpose));
    cipher.setAuthTag(raw.subarray(12, 28));
    const parsed = JSON.parse(Buffer.concat([cipher.update(raw.subarray(28)), cipher.final()]).toString());
    return typeof parsed.until === "number" && parsed.until > Date.now() ? parsed : null;
  } catch { return null; }
}

export async function gmailSession() {
  const user = await getSessionUser();
  const config = gmailConfig();
  const session = await getActiveSessionTokenHash();
  if (!user || user.role === "viewer" || !session || !config) return null;
  const key = createHash("sha256").update(JSON.stringify([config.client_secret, config.client_id, session, user.id, user.orgId])).digest();
  const jar = await cookies();
  const read = (name: string) => unseal(jar.get(name)?.value ?? "", key, name);
  const save = (name: string, data: object, seconds: number) => {
    const sealed = seal({ ...data, until: Date.now() + seconds * 1000 }, key, name);
    if (sealed.length > 3900) throw new Error("Gmail credential exceeds cookie limit");
    jar.set(name, sealed, { httpOnly: true, secure: config.origin.startsWith("https:"), sameSite: "lax", path: "/", maxAge: seconds });
  };
  const access = read(accessCookie);
  const connected = typeof access?.token === "string" && typeof access.email === "string" && access.sending === true
    ? { token: access.token, email: access.email } : null;
  return { user, config, read, save, connected, clear: (name: string) => jar.delete(name) };
}

export async function gmailRead<T>(token: string, path: string): Promise<T> {
  const response = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/" + path, {
    headers: { Authorization: "Bearer " + token }, cache: "no-store", redirect: "error",
    signal: AbortSignal.timeout(12000),
  });
  if (!response.ok) throw new Error("Gmail unavailable");
  return response.json();
}
