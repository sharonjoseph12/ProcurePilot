import Link from "next/link";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/session";
import { Logo } from "@/components/ui";

export default async function LandingPage() {
  if (await getSessionUser()) redirect("/app");

  return (
    <main id="main" className="shell" tabIndex={-1}>
      <header className="landing-nav">
        <Logo />
        <Link className="btn btn-ghost btn-sm" href="/login">Sign in</Link>
      </header>

      <section className="hero">
        <div className="stack hero-copy">
          <h1 className="display">Buy by email.</h1>
          <p className="lede">
            Send a requirement, review the negotiated price in your inbox and mark payment done.
          </p>
          <div className="row">
            <Link className="btn" href="/register">Start your workspace</Link>
          </div>
        </div>

        <aside className="hero-aside" aria-labelledby="workflow-heading">
          <h2 id="workflow-heading">From request to order</h2>
          <dl className="hero-workflow">
            <div>
              <dt>Capture the need</dt>
              <dd>Choose a supplier, material, quantity and price limits.</dd>
            </div>
            <div>
              <dt>Review the price</dt>
              <dd>ProcurePilot asks for a price and makes up to two counteroffers.</dd>
            </div>
            <div>
              <dt>Place the order</dt>
              <dd>Confirm the offer, pay the supplier and record payment in your inbox.</dd>
            </div>
          </dl>
        </aside>
      </section>
    </main>
  );
}
