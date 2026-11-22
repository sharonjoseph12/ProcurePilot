import Link from "next/link";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/session";
import { Logo } from "@/components/ui";

export default async function LandingPage() {
  if (await getSessionUser()) redirect("/app");

  return (
    <main id="main">
      <div className="shell">
        <header className="landing-nav">
          <Logo />
          <div className="row">
            <Link className="link-button" href="/login">
              Sign in
            </Link>
            <Link className="btn btn-sm" href="/register">
              Create account
            </Link>
          </div>
        </header>

        <section className="hero">
          <div className="stack" style={{ gap: "1.4rem" }}>
            <p className="eyebrow">Procurement intelligence for Indian MSMEs</p>
            <h1 className="display">Procurement that remembers.</h1>
            <p className="lede">
              Describe what you need. Compare supplier quotes on the number that matters —
              landed cost. Keep every quote, term, and outcome as evidence for the next
              purchase.
            </p>
            <div className="row">
              <Link className="btn" href="/register">
                Start your workspace
              </Link>
              <Link className="btn btn-ghost" href="/login">
                Sign in
              </Link>
            </div>
            <p className="hint">
              Built for the way MSMEs actually buy: messages, calls, PDFs, and a
              spreadsheet that never quite adds up.
            </p>
          </div>

          <aside className="hero-aside">
            <p className="eyebrow">What the workspace does</p>
            <div className="stack-sm">
              <p>
                <strong>Capture the need.</strong> Type or dictate a requirement. Review
                the quantity, target price, specifications, and delivery date before saving.
              </p>
              <p>
                <strong>Compare the real cost.</strong> Unit price, GST treatment, freight,
                packaging, and other charges become one landed unit cost.
              </p>
              <p>
                <strong>Build price memory.</strong> Every quote becomes evidence. See a
                typical range for your own purchases, with sample size and confidence.
              </p>
            </div>
          </aside>
        </section>

        <hr className="rule" />

        <section aria-labelledby="principles">
          <div style={{ paddingBlock: "1.5rem" }}>
            <p className="eyebrow" id="principles">
              Three principles
            </p>
          </div>
          <div className="principle">
            <span className="principle-index">01</span>
            <div className="stack-sm">
              <h2 style={{ fontSize: "1.5rem" }}>Remember every purchase</h2>
              <p className="meta">
                Quotes, terms, supplier responses, and the final landed cost stay linked to
                the requirement. Nothing is reconstructed from memory.
              </p>
            </div>
          </div>
          <div className="principle">
            <span className="principle-index">02</span>
            <div className="stack-sm">
              <h2 style={{ fontSize: "1.5rem" }}>Compare beyond the sticker price</h2>
              <p className="meta">
                A lower quote is not always a lower cost. GST treatment, freight,
                packaging, MOQ, and payment terms are explicit in every comparison.
              </p>
            </div>
          </div>
          <div className="principle">
            <span className="principle-index">03</span>
            <div className="stack-sm">
              <h2 style={{ fontSize: "1.5rem" }}>Show the evidence</h2>
              <p className="meta">
                Price ranges disclose how many observations they use. Missing delivery and
                quality history is labelled as not yet measured, never guessed.
              </p>
            </div>
          </div>
        </section>

        <footer className="footer">
          <span>ProcurePilot · INR · Asia/Kolkata</span>
          <span>
            <Link className="link" href="/login">
              Sign in
            </Link>
            {" · "}
            <Link className="link" href="/register">
              Create account
            </Link>
          </span>
        </footer>
      </div>
    </main>
  );
}
