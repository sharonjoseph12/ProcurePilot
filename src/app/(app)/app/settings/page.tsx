import type { Metadata } from "next";
import { changePassword, updateOrganization } from "@/app/actions/settings";
import { ActionForm } from "@/components/action-form";
import { Card, Fact, Field, PageHeader } from "@/components/ui";
import { paiseToRupeeInput } from "@/lib/format";
import { getOrganization } from "@/lib/queries";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string; error?: string }>;
}) {
  const user = await requireUser();
  const org = getOrganization(user.orgId);
  const query = await searchParams;

  return (
    <div className="app-page">
      <PageHeader
        eyebrow="Workspace"
        title="Settings"
        description="Business details, approval policy, and your account security."
      />

      {query.saved === "business" ? (
        <div className="form-error" role="status" style={{ borderStyle: "solid" }}>
          Business details saved.
        </div>
      ) : null}
      {query.saved === "password" ? (
        <div className="form-error" role="status" style={{ borderStyle: "solid" }}>
          Password changed. Other sessions were signed out.
        </div>
      ) : null}
      {query.error === "owner-only" ? (
        <div className="form-error" role="alert">
          Only the owner can change business settings.
        </div>
      ) : null}

      <section className="grid-2" style={{ alignItems: "start" }}>
        <Card title="Business details">
          {user.role === "owner" ? (
            <ActionForm action={updateOrganization} submitLabel="Save business details">
              <div className="field-grid">
                <Field label="Business name" htmlFor="name" required full>
                  <input
                    className="input"
                    id="name"
                    name="name"
                    defaultValue={org?.name ?? user.orgName}
                    required
                  />
                </Field>
                <Field label="Industry" htmlFor="industry">
                  <input
                    className="input"
                    id="industry"
                    name="industry"
                    defaultValue={org?.industry ?? ""}
                  />
                </Field>
                <Field label="City" htmlFor="city">
                  <input
                    className="input"
                    id="city"
                    name="city"
                    defaultValue={org?.city ?? ""}
                  />
                </Field>
                <Field label="State" htmlFor="state">
                  <input
                    className="input"
                    id="state"
                    name="state"
                    defaultValue={org?.state ?? ""}
                  />
                </Field>
                <Field label="GSTIN" htmlFor="gstin" hint="15 characters, if registered.">
                  <input
                    className="input"
                    id="gstin"
                    name="gstin"
                    defaultValue={org?.gstin ?? ""}
                    maxLength={15}
                  />
                </Field>
                <Field
                  label="Approval threshold"
                  htmlFor="approvalThreshold"
                  hint="Agreements whose landed total exceeds this amount require an owner to approve; buyers submit them for owner approval. Set 0 for no threshold."
                  full
                >
                  <input
                    className="input"
                    id="approvalThreshold"
                    name="approvalThreshold"
                    inputMode="decimal"
                    placeholder="0"
                    defaultValue={paiseToRupeeInput(org?.approvalThresholdPaise ?? 0)}
                  />
                </Field>
              </div>
            </ActionForm>
          ) : (
            <div className="grid-2">
              <Fact label="Business name">{org?.name ?? user.orgName}</Fact>
              <Fact label="Industry">{org?.industry || "Not set"}</Fact>
              <Fact label="Location">
                {[org?.city, org?.state].filter(Boolean).join(", ") || "Not set"}
              </Fact>
              <Fact label="GSTIN">{org?.gstin || "Not set"}</Fact>
              <p className="meta" style={{ gridColumn: "1 / -1" }}>
                Only the owner can edit business details.
              </p>
            </div>
          )}
        </Card>

        <div className="stack">
          <Card title="Your account">
            <div className="grid-2">
              <Fact label="Name">{user.name}</Fact>
              <Fact label="Role">{user.role}</Fact>
              <Fact label="Email">{user.email}</Fact>
            </div>
          </Card>

          <Card title="Change password">
            <ActionForm action={changePassword} submitLabel="Change password">
              <Field label="Current password" htmlFor="currentPassword" required>
                <input
                  className="input"
                  id="currentPassword"
                  name="currentPassword"
                  type="password"
                  autoComplete="current-password"
                  required
                />
              </Field>
              <Field
                label="New password"
                htmlFor="newPassword"
                hint="At least 10 characters. All other sessions will be signed out."
                required
              >
                <input
                  className="input"
                  id="newPassword"
                  name="newPassword"
                  type="password"
                  autoComplete="new-password"
                  minLength={10}
                  required
                />
              </Field>
              <Field label="Confirm new password" htmlFor="confirmPassword" required>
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
          </Card>
        </div>
      </section>
    </div>
  );
}
