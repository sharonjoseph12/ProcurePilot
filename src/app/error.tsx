"use client";

import Link from "next/link";

export default function RootError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="app-page" style={{ maxWidth: "40rem", margin: "4rem auto", padding: "1.5rem" }}>
      <div className="card stack">
        <span className="eyebrow">Unexpected error</span>
        <h1 style={{ margin: 0 }}>Something went wrong</h1>
        <p className="meta" style={{ margin: 0 }}>
          {error.message || "The page encountered an unexpected interruption."}
          {error.digest ? ` (Ref: ${error.digest})` : ""}
        </p>
        <div className="row">
          <button className="btn" type="button" onClick={reset}>
            Try again
          </button>
          <Link className="btn btn-ghost" href="/app">
            Back to overview
          </Link>
        </div>
      </div>
    </main>
  );
}
