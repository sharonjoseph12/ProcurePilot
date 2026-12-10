"use client";

import Link from "next/link";

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="app-page">
      <div className="card stack">
        <span className="eyebrow">Workspace error</span>
        <h1 style={{ margin: 0 }}>Could not load this view</h1>
        <p className="meta" style={{ margin: 0 }}>
          {error.message || "A server error interrupted loading this workspace screen."}
          {error.digest ? ` (Ref: ${error.digest})` : ""}
        </p>
        <div className="row">
          <button className="btn" type="button" onClick={reset}>
            Retry view
          </button>
          <Link className="btn btn-ghost" href="/app">
            Overview
          </Link>
        </div>
      </div>
    </div>
  );
}
