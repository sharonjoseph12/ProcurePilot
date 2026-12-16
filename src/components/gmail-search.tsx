"use client";

import { useActionState, useState } from "react";
import { disconnectGmail, importGmail, previewGmail, searchGmail } from "@/app/actions/gmail";
import { ActionForm, SubmitButton } from "./action-form";
import { formatDateTime } from "@/lib/format";
import { likelySupplierMail } from "@/lib/mail-agent";
import { MailReview } from "./mail-review";

export function GmailSearch({ email, localAI, configured = true }: {
  email?: string; localAI: boolean; configured?: boolean;
}) {
  const [state, search, pending] = useActionState(searchGmail, {});
  const [query, setQuery] = useState('newer_than:90d {quotation quotes invoice RFQ MOQ freight "revised price"}');
  const [pasted, setPasted] = useState("");
  const messages = state.account === email ? state.messages : undefined;
  const likely = messages?.filter(m => likelySupplierMail(m.subject)).length ?? 0;
  return <div className="stack">
    {email ? <>
      <div className="spread">
        <strong style={{overflowWrap: "anywhere"}}>{email}</strong>
        <form action={disconnectGmail}><button className="btn btn-ghost btn-sm">Disconnect locally</button></form>
      </div>
      <form action={search} className="stack-sm">
        <label className="eyebrow" htmlFor="gmail-search">Search Gmail</label>
        <input name="keywords" id="gmail-search" className="input" maxLength={250} required
          value={query} onChange={e => setQuery(e.target.value)} />
        <div className="spread">
          <span className="meta">Includes sent mail. Only selected messages are opened.</span>
          <SubmitButton label="Find supplier mail" />
        </div>
      </form>
      {state.error && <p role="alert">{state.error}</p>}
      {pending && <p role="status">Checking message headers…</p>}
      {!pending && messages && <div className="stack-sm">
        <p role="status">{messages.length
          ? `${messages.length} headers scanned · ${likely} likely supplier messages by subject`
          : "No matches. Try a supplier email address or a different date range."}</p>
        {messages.length === 10 && <p className="meta">Showing the first 10 matches. Narrow your Gmail search to see other messages.</p>}
        {messages.map(message => <MailChoice key={message.id} message={message} email={email} localAI={localAI} />)}
      </div>}
      <p className="meta">Session access lasts up to one hour. To remove Google’s grant, visit <a href="https://myaccount.google.com/connections" className="link" target="_blank" rel="noreferrer">Google connections</a>.</p>
    </> : configured ? <div className="row">
      <a className="btn" href="/api/auth/gmail/start">Connect Gmail</a>
      <span className="meta">Read-only access for up to one hour.</span>
    </div> : <p>Gmail is unavailable. Paste a message to review it privately.</p>}
    <details className="disclosure" open={!email}>
      <summary>Analyze pasted email</summary>
      <form className="stack-sm" onSubmit={event => {
        event.preventDefault();
        setPasted(String(new FormData(event.currentTarget).get("body")).trim());
      }}>
        <label htmlFor="mailBody">Supplier message</label>
        <textarea className="textarea" name="body" id="mailBody" rows={5} required maxLength={20000}
          onChange={() => setPasted("")} />
        <div><button className="btn btn-sm">Extract quotes</button></div>
      </form>
      {pasted && <MailReview key={pasted} body={pasted} localAI={localAI} />}
    </details>
  </div>;
}

function MailChoice({ message, email, localAI }: {
  message: { id: string; from: string; subject: string; received: string }; email: string; localAI: boolean;
}) {
  const [result, setResult] = useState<{ body?: string; error?: string }>({});
  const [loading, setLoading] = useState(false);
  async function read() {
    if (result.body) return setResult({});
    setLoading(true);
    try { setResult(await previewGmail(email, message.id)); }
    catch { setResult({ error: "Reconnect Gmail and retry." }); }
    finally { setLoading(false); }
  }
  return <section className="mail-choice stack-sm">
    <div className="spread">
      <div className="stack-sm">
        {likelySupplierMail(message.subject) && <span className="eyebrow">Likely supplier mail</span>}
        <strong>{message.subject || "No subject"}</strong>
        <span className="meta">{message.from} · {formatDateTime(message.received)}</span>
      </div>
      <div className="row">
        <a className="link" href={`https://mail.google.com/mail/?authuser=${encodeURIComponent(email)}#all/${encodeURIComponent(message.id)}`} target="_blank" rel="noreferrer">Gmail ↗</a>
        <button type="button" className="btn btn-sm" disabled={loading} aria-expanded={!!result.body} onClick={read}>
          {loading ? "Extracting…" : result.body ? "Close review" : "Extract quotes"}
        </button>
      </div>
    </div>
    {result.error && <p role="alert">{result.error}</p>}
    {result.body && <MailReview body={result.body} localAI={localAI}>
      <ActionForm action={importGmail} submitLabel="Import message to inbox" submitClassName="btn btn-sm"
        confirmSubmit="Share this email’s full plain text and quoted history with your workspace?">
        <input type="hidden" name="id" value={message.id} />
        <input type="hidden" name="account" value={email} />
        <span className="meta">Shares the plain text and quoted history. Attachments are excluded.</span>
      </ActionForm>
    </MailReview>}
  </section>;
}
