import { createHash, randomBytes } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { flowCookie, gmailSession, scope, settings } from "@/lib/gmail";

export async function GET(request: NextRequest) {
  const session = await gmailSession();
  if (!session) return NextResponse.redirect(new URL(settings, request.url));
  const { config } = session;
  if (request.headers.get("host") !== new URL(config.origin).host) {
    return NextResponse.redirect(new URL(settings, config.origin));
  }
  const state = randomBytes(32).toString("base64url");
  const verifier = randomBytes(48).toString("base64url");
  session.save(flowCookie, { state, verifier }, 600);
  const params = new URLSearchParams({
    client_id: config.client_id, redirect_uri: config.redirect_uri, response_type: "code",
    state, scope, access_type: "online", prompt: "select_account",
    code_challenge: createHash("sha256").update(verifier).digest("base64url"), code_challenge_method: "S256",
  });
  return NextResponse.redirect("https://accounts.google.com/o/oauth2/v2/auth?" + params, {
    headers: { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" },
  });
}
