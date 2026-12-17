import Link from "next/link";
import { Badge, Card, Fact } from "./ui";
import { installedModels, models } from "@/lib/ollama";
import { ModelCheck } from "./model-check";

export async function PrivacyPanel({ canDraft }: { canDraft: boolean }) {
  const local = process.env.LOCAL_AI === "true";
  const installed = await installedModels();
  function status(model: string) {
    if (!installed) return "Ollama unavailable · run pnpm ai:start";
    return installed.has(model) ? model + " · installed" : "Missing · ollama pull " + model;
  }
  return <div className="stack">
    <Card title="AI & privacy" actions={<Badge tone={local ? "solid" : "outline"}>{local ? "Local mode" : "Server settings"}</Badge>}>
      <div className="stack">
        <div className="grid-2">
          <Fact label="Negotiation model">{!local ? "Standard drafts" : status(models.negotiation)}</Fact>
          <Fact label="Document model">{local ? status(models.documents) : "Rules and OCR"}</Fact>
          <Fact label="Workspace storage">SQLite on the app server</Fact>
        </div>
        {local && canDraft && <ModelCheck />}
        <p className="meta">Local processing runs on the computer hosting ProcurePilot. On a remote deployment, browser input travels to that server.</p>
      </div>
    </Card>
    <Card title="Where information goes">
      <div className="stack">
        <p><strong>Negotiation.</strong> Ollama can phrase the first discount question. It receives only the price topic. Rules set the numbers and limit negotiation to two counters.</p>
        <p><strong>Files.</strong> Purchase conversations are stored in this workspace. Cloud AI is disabled.</p>
        <p><strong>Messaging.</strong> Gmail sends each request and up to two price counters. The maximum stays private. Confirming a price asks the supplier for payment details.</p>
        <Link className="link" href="/app/settings?view=integrations">Review channel settings</Link>
      </div>
    </Card>
  </div>;
}
