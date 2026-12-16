import Link from "next/link";
import { Badge, Card, Fact } from "./ui";
import { voiceInstalled } from "@/lib/voice";
import { getLlmStatus } from "@/lib/llm";
import { ModelCheck } from "./model-check";

export async function PrivacyPanel({ canDraft }: { canDraft: boolean }) {
  const local = process.env.LOCAL_AI === "true";
  const cloud = getLlmStatus();
  let running = false;
  if (local) {
    try {
      const res = await fetch("http://127.0.0.1:18089/v1/models", {
        cache: "no-store", redirect: "error", signal: AbortSignal.timeout(1500),
      });
      running = res.ok && (await res.json()).data.some((m: { id: string }) => m.id === "procurepilot");
    } catch { /* Local service may be stopped. */ }
  }
  return <div className="stack">
    <Card title="AI & privacy" actions={<Badge tone={local ? "solid" : "outline"}>{local ? "Local mode" : "Server settings"}</Badge>}>
      <div className="stack">
        <div className="grid-2">
          <Fact label="Negotiation model">{!local ? "Standard drafts" : running ? "Local service online" : "Unavailable · run pnpm ai:start"}</Fact>
          <Fact label="Cloud AI">{local ? "Disabled" : cloud.provider ?? "No key configured"}</Fact>
          <Fact label="Voice notes">{!local ? "Disabled" : voiceInstalled() ? "Whisper small installed" : "Run pnpm voice:setup"}</Fact>
          <Fact label="Workspace storage">SQLite on the app server</Fact>
        </div>
        {local && canDraft && <ModelCheck />}
        <p className="meta">Local processing runs on the computer hosting ProcurePilot. On a remote deployment, browser input travels to that server.</p>
      </div>
    </Card>
    <Card title="Where information goes">
      <div className="stack">
        <p><strong>Negotiation.</strong> Local drafting receives the selected priority. Rehearsal adds a category describing past concessions. Prices, supplier names and the private ceiling stay outside the prompt. Review the complete message before sending.</p>
        <p><strong>Files.</strong> Documents are stored on the app server. {cloud.configured ? "Cloud extraction can send file contents to the configured AI provider." : "Cloud extraction is inactive."} Voice processing uses memory. A confirmed transcript becomes part of the saved quote.</p>
        <p><strong>Messaging.</strong> Approved sends share the recipient and message with the channel provider. Incoming webhooks can retrieve contact details or email text. Local mode does not disconnect messaging.</p>
        <Link className="link" href="/app/settings?view=integrations">Review channel settings</Link>
      </div>
    </Card>
  </div>;
}
