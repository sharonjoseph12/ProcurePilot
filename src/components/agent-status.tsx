"use client";

import { useAgentThinking } from "./live-store";

export type AgentTone = "sent" | "clarify" | "help" | "done";

export function AgentStatus({ id, channel, live, tone, title, detail, preview }: {
  id: string; channel: "email" | "whatsapp";
  /** Whether a new supplier reply could change this request (it is waiting on the supplier). */
  live: boolean; tone: AgentTone; title: string; detail: string; preview?: string;
}) {
  const thinking = useAgentThinking(id, channel) && live;
  return <div className={"agent-status agent-" + (thinking ? "thinking" : tone)} role="status" aria-live="polite">
    <span className="agent-dot" aria-hidden />
    <div className="stack-sm">
      <strong>{thinking ? "Agent is thinking…" : title}</strong>
      <span className="meta">{thinking ? (channel === "whatsapp" ? "Reading the supplier's WhatsApp reply." : "Reading new supplier replies in Gmail.") : detail}</span>
      {!thinking && preview && <blockquote className="agent-preview">{preview}</blockquote>}
    </div>
  </div>;
}
