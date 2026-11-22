import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { register } from "@/app/actions/auth";
import { ActionForm } from "@/components/action-form";
import { Field } from "@/components/ui";
import { getSessionUser } from "@/lib/session";

export const metadata: Metadata = { title: "Create account" };

export default async function RegisterPage() {
  if (await getSessionUser()) redirect("/app");

  return (
    <>
      <div className="stack-sm">
        <p className="eyebrow">New workspace</p>
        <h1 style={{ fontSize: "2rem" }}>Create your account</h1>
        <p className="meta">
          One business, one procurement record. You can invite colleagues in a later phase.
        </p>
      </div>

      <div className="card">
        <ActionForm action={register} submitLabel="Create workspace">
          <Field label="Business name" htmlFor="orgName" required>
            <input
              className="input"
              id="orgName"
              name="orgName"
              type="text"
              autoComplete="organization"
              required
            />
          </Field>
          <Field label="Your name" htmlFor="name" required>
            <input
              className="input"
              id="name"
              name="name"
              type="text"
              autoComplete="name"
              required
            />
          </Field>
          <Field label="Email" htmlFor="email" required>
            <input
              className="input"
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              required
            />
          </Field>
          <Field
            label="Password"
            htmlFor="password"
            hint="At least 10 characters. Use a password manager if you can."
            required
          >
            <input
              className="input"
              id="password"
              name="password"
              type="password"
              autoComplete="new-password"
              minLength={10}
              required
            />
          </Field>
          <Field label="Confirm password" htmlFor="confirmPassword" required>
            <input
              className="input"
              id="confirmPassword"
              name="confirmPassword"
              type="password"
              autoComplete="new-password"
              minLength={10}
              required
            />
          </Field>
        </ActionForm>
      </div>

      <p className="meta">
        Already have an account?{" "}
        <Link className="link" href="/login">
          Sign in
        </Link>
      </p>
    </>
  );
}
