"use client";

import { useState } from "react";
import { chatMessages } from "@/lib/imports";

export function ChatImport({ onUse }: {onUse: (body: string) => void}) {
  const [messages, setMessages] = useState<ReturnType<typeof chatMessages>>([]);
  const [sender, setSender] = useState("");
  const [filter, setFilter] = useState("");
  const [notice, setNotice] = useState("");
  const [pending,setPending] = useState(false);
  async function load(file?: File) {
    setSender(""); setFilter(""); setMessages([]); setNotice("");
    if (!file) return;
    if (!/\.txt$/i.test(file.name) || file.size > 5000000) return setNotice("Choose an exported .txt file up to 5 MB.");
    setPending(true);
    try {
      const items = chatMessages(await file.text());
      setMessages(items);
      if (!items.length) setNotice("No timestamped messages found. Try pasting a supplier message instead.");
    } catch { setNotice("Unable to read this chat."); }
    finally { setPending(false); }
  }
  const matches = messages.filter(m => m.sender === sender && m.body.toLowerCase().includes(filter.toLowerCase()));
  return <div className="stack-sm">
    <p className="meta">Export the WhatsApp chat without media. Open the .txt file here. Only the message you select is copied into the quote form.</p>
    <input aria-label="WhatsApp chat export" type="file" className="input" accept=".txt" disabled={pending} onChange={e => load(e.target.files?.[0])}/>
    <span className="meta" role="status">{pending ? "Reading…" : notice}</span>
    {messages.length > 0 && <>
      <select className="select" aria-label="Supplier in chat" value={sender} onChange={e => setSender(e.target.value)}>
        <option value="">Choose the sender</option>{[...new Set(messages.map(m => m.sender))].map(name => <option key={name}>{name}</option>)}
      </select>
      {sender && <>
        <input className="input" aria-label="Find message" placeholder="Search by product or amount" value={filter} onChange={e => setFilter(e.target.value)} />
        <p className="meta">{matches.length > 50 ? "Showing the latest 50 of " : ""}{matches.length} matches · Choose a message to extract</p>
        <div className="import-preview stack-sm">{matches.slice(0,50).map((m,i) =>
          <button type="button" className="message-choice" key={i} disabled={m.body.length > 5000} onClick={() => onUse(m.body)}>
            <span className="meta">{m.stamp}{m.body.length > 5000 ? " · Too long, paste a shorter excerpt" : ""}</span>
            <span>{m.body}</span>
          </button>)}</div>
      </>}
    </>}
  </div>;
}
