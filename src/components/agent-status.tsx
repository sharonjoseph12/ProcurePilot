"use client";

import { useSyncing } from "./mail-sync";

export type AgentTone = "sent" | "clarify" | "help" | "done";

export function AgentStatus({ live, tone, title, detail, preview }: {
  /** Whether a Gmail check could change this request (it is waiting on the supplier). */
  live: boolean; tone: AgentTone; title: string; detail: string; preview?: string;
}) {
  const thinking = useSyncing() && live;
  return <div className={"agent-status agent-" + (thinking ? "thinking" : tone)} role="status" aria-live="polite">
    <span className="agent-dot" aria-hidden />
    <div className="stack-sm">
      <strong>{thinking ? "Agent is thinking…" : title}</strong>
      <span className="meta">{thinking ? "Reading new supplier replies in Gmail." : detail}</span>
      {!thinking && preview && <blockquote className="agent-preview">{preview}</blockquote>}
    </div>
  </div>;
}
