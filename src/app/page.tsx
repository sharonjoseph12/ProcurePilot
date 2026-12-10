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
          <h1 className="display">Procurement that remembers.</h1>
          <p className="lede">
            One buying workspace for Indian businesses. Compare landed costs, follow up with
            suppliers, and keep a record of the terms that worked.
          </p>
          <div className="row">
            <Link className="btn" href="/register">Start your workspace</Link>
          </div>
        </div>

        <aside className="hero-aside" aria-labelledby="workflow-heading">
          <h2 id="workflow-heading">From requirement to receipt</h2>
          <dl className="hero-workflow">
            <div>
              <dt>Capture the need</dt>
              <dd>Describe a purchase, then review the quantity, specifications, and delivery date.</dd>
            </div>
            <div>
              <dt>Compare supplier quotes</dt>
              <dd>See unit price, GST, freight, and payment terms alongside landed cost.</dd>
            </div>
            <div>
              <dt>Keep the evidence</dt>
              <dd>Use past prices and recorded delivery and quality outcomes on the next purchase.</dd>
            </div>
          </dl>
        </aside>
      </section>
    </main>
  );
}
