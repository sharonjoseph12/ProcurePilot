import { NextRequest, NextResponse } from "next/server";
import { accessCookie, flowCookie, gmailRead, gmailSession, scope, settings } from "@/lib/gmail";
import { writeAudit } from "@/lib/audit";
import { getDb } from "@/lib/db";

export async function GET(request: NextRequest) {
  const session = await gmailSession();
  const finish = (status: string) => NextResponse.redirect(
    new URL(settings + "&gmail=" + status, session?.config.origin ?? request.url),
    { status: 303, headers: { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } });
  if (!session) return finish("expired");
  const { config, user } = session;
  const flow = session.read(flowCookie);
  const params = request.nextUrl.searchParams;
  if (!flow || typeof flow.verifier !== "string" || !params.get("state") || params.get("state") !== flow.state)
    return finish("expired");
  session.clear(flowCookie);
  const code = params.get("code");
  if (!code || params.has("error")) return finish("declined");
  try {
    const response = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST", cache: "no-store", redirect: "error", signal: AbortSignal.timeout(12000),
      body: new URLSearchParams({
        client_id: config.client_id, client_secret: config.client_secret, redirect_uri: config.redirect_uri,
        grant_type: "authorization_code", code, code_verifier: flow.verifier,
      }),
    });
    if (!response.ok) return finish("failed");
    const grant = await response.json();
    if (typeof grant.scope !== "string" || !scope.split(" ").every(s => grant.scope.split(" ").includes(s)) || typeof grant.access_token !== "string" ||
        !Number.isInteger(grant.expires_in) || grant.expires_in < 60) return finish("failed");
    const profile = await gmailRead<{emailAddress: string}>(grant.access_token, "profile?fields=emailAddress");
    if (!profile.emailAddress) return finish("failed");
    writeAudit(getDb(), { orgId: user.orgId, userId: user.id, action: "gmail.connect", entityType: "user", entityId: user.id });
    session.save(accessCookie, { token: grant.access_token, email: profile.emailAddress, sending: true }, Math.min(3600, grant.expires_in) - 30);
    return finish("connected");
  } catch { return finish("failed"); }
}
