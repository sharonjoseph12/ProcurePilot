import Link from "next/link";
import { Logo } from "@/components/ui";

export default function NotFound() {
  return (
    <main id="main" className="auth-shell">
      <div className="auth-card">
        <Logo />
        <div className="stack-sm">
          <p className="eyebrow">404</p>
          <h1 className="page-title">That record is not here.</h1>
          <p className="lede">
            The page may have moved, or the record belongs to another workspace.
          </p>
        </div>
        <div className="row">
          <Link className="btn" href="/app">
            Back to overview
          </Link>
          <Link className="btn btn-ghost" href="/">
            Home
          </Link>
        </div>
      </div>
    </main>
  );
}
