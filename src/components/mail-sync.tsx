"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { syncPurchases } from "@/app/actions/buying";

export function MailSync() {
  const router = useRouter();
  const [error, setError] = useState("");
  const [checking, setChecking] = useState(false);
  const [checkedAt, setCheckedAt] = useState("");
  const busy = useRef(false);

  const check = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    setChecking(true);
    try {
      setError(await syncPurchases());
      setCheckedAt(new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }));
      router.refresh();
    } catch {
      setError("Unable to check Gmail. Retrying automatically.");
    } finally {
      busy.current = false;
      setChecking(false);
    }
  }, [router]);

  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    const loop = async () => {
      await check();
      if (!stopped) timer = setTimeout(loop, 20000);
    };
    timer = setTimeout(loop, 1000);
    return () => { stopped = true; clearTimeout(timer); };
  }, [check]);

  return <div className="row" role="status" style={{ alignItems: "center", gap: "0.75rem", flexWrap: "wrap" }}>
    <button type="button" className="btn btn-ghost" onClick={check} disabled={checking}>
      {checking ? "Checking Gmail…" : "Check replies now"}
    </button>
    <span className="meta">Auto-checks every 20 seconds{checkedAt && ` · Last checked ${checkedAt}`}</span>
    {error && <p className="form-error">{error} <a className="link" href="/api/auth/gmail/start">Reconnect Gmail</a></p>}
  </div>;
}
