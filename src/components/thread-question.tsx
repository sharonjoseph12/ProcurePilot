"use client";

import { useState } from "react";
import { CopyButton } from "./copy-button";

export function ThreadQuestion({ draft }: { draft: (priority: string) => Promise<string | null> }) {
  const [topic, setTopic] = useState("price");
  const [busy, setBusy] = useState(false);
  const [answer, setAnswer] = useState<string | null>();
  async function suggest() {
    setBusy(true);
    setAnswer(undefined);
    setAnswer(await draft(topic).catch(() => null));
    setBusy(false);
  }
  return <div className="stack-sm">
    <div className="thread-filter">
      <label className="stack-sm">Negotiation priority
        <select className="select" disabled={busy} value={topic}
          onChange={event => { setTopic(event.target.value); setAnswer(undefined); }}>
          <option value="price">Lower unit price</option>
          <option value="freight">Include freight</option>
          <option value="delivery">Earlier delivery</option>
          <option value="credit">Longer credit</option>
        </select>
      </label>
      <button className="btn btn-ghost" type="button" onClick={suggest} disabled={busy}>
        {busy ? "Drafting…" : "Draft question locally"}
      </button>
    </div>
    <p className="meta">Only the selected priority goes to the local model. Review the question before sharing.</p>
    <div role="status">
      {answer ? <div className="spread"><p>{answer}</p><CopyButton text={answer} /></div>
        : answer === null ? "No usable draft. Check the local model or try another priority." : null}
    </div>
  </div>;
}
