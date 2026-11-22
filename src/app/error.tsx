"use client";

import Link from "next/link";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <main id="main" className="auth-shell">
      <div className="auth-card">
        <p className="eyebrow">Something went wrong</p>
        <h1 className="page-title">The page could not be loaded.</h1>
        <p className="lede">
          Your data was not changed by this error. Try again, or return to the overview.
        </p>
        <div className="row">
          <button className="btn" onClick={reset} type="button">
            Try again
          </button>
          <Link className="btn btn-ghost" href="/app">
            Overview
          </Link>
        </div>
      </div>
    </main>
  );
}
