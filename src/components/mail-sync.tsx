"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { mailboxVersion, syncPurchases } from "@/app/actions/buying";

// Shared "the agent is reading Gmail" flag, so each Inbox card can show it.
let syncing = false;
const listeners = new Set<() => void>();
function setSyncing(value: boolean) {
  syncing = value;
  listeners.forEach(listener => listener());
}
export function useSyncing() {
  return useSyncExternalStore(
    listener => { listeners.add(listener); return () => { listeners.delete(listener); }; },
    () => syncing,
    () => false,
  );
}

const WATCH_MS = 4000;

// Syncs once on load, then watches Gmail's mailbox version (one tiny API call
// every few seconds while the tab is visible) and syncs only when it changes.
export function MailSync() {
  const router = useRouter();
  const [error, setError] = useState("");
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    let stopped = false;
    let version: string | null = null;
    let timer: ReturnType<typeof setTimeout>;

    async function sync() {
      setSyncing(true);
      try {
        const message = await syncPurchases();
        if (!stopped) { setError(message); router.refresh(); }
      } catch {
        if (!stopped) setError("Unable to check Gmail. Refresh to try again.");
      } finally {
        setSyncing(false);
      }
    }

    let busy = false;
    async function watch() {
      if (stopped || busy) return;
      busy = true;
      clearTimeout(timer);
      if (document.visibilityState === "visible") {
        try {
          const next = await mailboxVersion();
          if (next && next !== version) { version = next; await sync(); }
        } catch { /* Next tick retries. */ }
      }
      busy = false;
      if (!stopped) timer = setTimeout(watch, WATCH_MS);
    }

    // Read the version before the first sync so nothing arriving during it is missed.
    void (async () => {
      busy = true;
      version = await mailboxVersion().catch(() => null);
      await sync();
      busy = false;
      void watch();
    })();
    const onVisible = () => { if (document.visibilityState === "visible") void watch(); };
    document.addEventListener("visibilitychange", onVisible);
    return () => { stopped = true; clearTimeout(timer); document.removeEventListener("visibilitychange", onVisible); };
  }, [router]);

  return error ? <p role="status" className="form-error mail-sync">{error} <a className="link" href="/api/auth/gmail/start">Reconnect Gmail</a></p> : null;
}
