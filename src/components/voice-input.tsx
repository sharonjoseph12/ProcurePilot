"use client";

import { useRef, useState, useTransition } from "react";
import { readVoice } from "@/app/actions/voice";

export function VoiceInput({ onUse }: { onUse: (text: string) => void }) {
  const file = useRef<HTMLInputElement>(null);
  const [language, setLanguage] = useState("auto");
  const [pending, start] = useTransition();
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  function run(translate: boolean) {
    const audio = file.current?.files?.[0];
    if (!audio || audio.size > 6000000) return setError("Select an audio file up to 6 MB.");
    setText("");
    setError("");
    start(async () => {
      try {
        const result = await readVoice(audio, language, translate);
        if (result.text) setText(result.text);
        else setError(result.error ?? "No speech found.");
      } catch { setError("Transcription failed. Retry with a shorter clip."); }
    });
  }
  return <details className="disclosure">
    <summary>Supplier voice note · Local Whisper</summary>
    <div className="stack">
      <p className="meta">Choose a saved voice message up to 90 seconds and 6 MB. Audio is processed on the app server and discarded.</p>
      <input className="input" type="file" accept="audio/*,.opus,.webm" ref={file} disabled={pending}
        aria-label="Voice note" onChange={() => { setText(""); setError(""); }} />
      <select className="select" aria-label="Spoken language" disabled={pending} value={language}
        onChange={e => { setLanguage(e.target.value); setText(""); }}>
        <option value="auto">Detect language</option><option value="en">English</option>
        <option value="ml">Malayalam</option><option value="hi">Hindi</option><option value="ta">Tamil</option>
      </select>
      <div className="row">
        <button className="btn btn-sm" type="button" disabled={pending} onClick={() => run(true)}>Translate to English</button>
        <button className="btn btn-sm btn-ghost" type="button" disabled={pending} onClick={() => run(false)}>Transcribe</button>
      </div>
      <span role="status" className="meta">{pending ? "Listening locally…" : error}</span>
      {text && <>
        <textarea className="textarea" aria-label="Review voice transcript" value={text} onChange={e => setText(e.target.value)} />
        <p className="meta">Check every figure. English text works best for extraction. Applying replaces the current quote fields. Select the supplier after review.</p>
        <button type="button" className="btn" disabled={!text.trim()} onClick={() => onUse(text.trim())}>Use transcript & extract</button>
      </>}
    </div>
  </details>;
}
