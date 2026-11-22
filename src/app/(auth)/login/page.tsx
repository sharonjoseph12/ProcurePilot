import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { login } from "@/app/actions/auth";
import { ActionForm } from "@/components/action-form";
import { Field } from "@/components/ui";
import { getSessionUser } from "@/lib/session";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage() {
  if (await getSessionUser()) redirect("/app");

  return (
    <>
      <div className="stack-sm">
        <p className="eyebrow">Welcome back</p>
        <h1 style={{ fontSize: "2rem" }}>Sign in</h1>
        <p className="meta">Your requirements and supplier history are waiting.</p>
      </div>

      <div className="card">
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
