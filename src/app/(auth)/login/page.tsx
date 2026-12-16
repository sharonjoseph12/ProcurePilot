import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { demoLogin, login } from "@/app/actions/auth";
import { ActionForm } from "@/components/action-form";
import { Field } from "@/components/ui";
import { getSessionUser } from "@/lib/session";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage() {
  if (await getSessionUser()) redirect("/app");

  return (
    <>
      <h1 className="page-title">Sign in</h1>
      <aside className="login-art" aria-label="ProcurePilot overview">
        <div className="login-copy">
          <h2>From first quote<br />to final receipt.</h2>
          <p>Compare offers, negotiate terms and track every delivery in one workspace.</p>
        </div>
        <div className="contours" aria-hidden="true">
          {Array.from({ length: 32 }, (_, i) => (
            <i key={i} style={{ transform: `rotate(${i * 2.6}deg) translateY(${i * 0.65}%)` }} />
          ))}
        </div>
      </aside>

      <div className="card login-panel">
        <ActionForm action={login} submitLabel="Sign in">
          <Field label="Email" htmlFor="email">
            <input
              className="input"
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              required
            />
          </Field>
          <Field label="Password" htmlFor="password">
            <input
              className="input"
              id="password"
              name="password"
              type="password"
              autoComplete="current-password"
              required
            />
          </Field>
        </ActionForm>

        {process.env.NODE_ENV === "development" ? (
          <ActionForm className="demo-entry" action={demoLogin} submitLabel="Try demo login" submitClassName="btn btn-ghost">
            <p className="meta">Explore sample quotes, negotiations and orders. Each demo is private and starts fresh.</p>
          </ActionForm>
        ) : null}
      </div>

      <p className="meta">
        New to ProcurePilot?{" "}
        <Link className="link" href="/register">
          Create a workspace
        </Link>
      </p>
    </>
  );
}
