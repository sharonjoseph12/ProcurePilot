import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { draftOutreach, updateOutreach } from "@/app/actions/outreach";
import { createQuote } from "@/app/actions/quotes";
import { setRequirementStatus } from "@/app/actions/requirements";
import { ActionForm } from "@/components/action-form";
import { CopyButton } from "@/components/copy-button";
import { QuoteComposer } from "@/components/quote-composer";
import {
  Badge,
  BenchmarkBar,
  Card,
  EmptyState,
  Fact,
  Field,
  PageHeader,
  PositionBadge,
  SourceNote,
  StatusBadge,
} from "@/components/ui";
import { classifyQuote, computeBenchmark } from "@/lib/benchmark";
import type { RequirementStatus } from "@/lib/db/schema";
import { formatDate, formatDateTime, formatINR } from "@/lib/format";
import {
  getBenchmarkObservations,
  getOutreachForRequirement,
  getQuotesForRequirement,
  getRequirement,
  getSuppliers,
} from "@/lib/queries";
import { requireUser } from "@/lib/session";
import { nextStatuses, REQUIREMENT_STATUS_LABELS } from "@/lib/status";
import {
  nextOutreachStatuses,
  OUTREACH_CHANNEL_LABELS,
  OUTREACH_STATUS_LABELS,
} from "@/lib/outreach";

export const metadata: Metadata = { title: "Requirement" };

function statusActionLabel(status: RequirementStatus): string {
  if (status === "sourcing") return "Reopen sourcing";
  if (status === "quoted") return "Mark quoted";
  if (status === "negotiating") return "Start negotiating";
  if (status === "approved") return "Approve";
  if (status === "closed") return "Close";
  if (status === "cancelled") return "Cancel";
  return `Move to ${REQUIREMENT_STATUS_LABELS[status].toLowerCase()}`;
}

function confirmFor(status: RequirementStatus): string | undefined {
  if (status === "cancelled") {
    return "Cancel this requirement? Quotes and outreach stay on record.";
  }
  if (status === "closed") return "Close this requirement?";
  return undefined;
}

function gstLabel(rateBp: number): string {
  const percent = rateBp / 100;
  return `${Number.isInteger(percent) ? percent : percent.toFixed(2)}%`;
}

export default async function RequirementPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await requireUser();
  const { id } = await params;
  const requirement = getRequirement(user.orgId, id);
  if (!requirement) notFound();

  const quotes = getQuotesForRequirement(user.orgId, requirement.id);
  const outreachRows = getOutreachForRequirement(user.orgId, requirement.id);
  const suppliers = getSuppliers(user.orgId);
  const contacted = new Set(outreachRows.map((row) => row.supplierId));
  const availableSuppliers = suppliers.filter((supplier) => !contacted.has(supplier.id));
  const benchmark = computeBenchmark(
    getBenchmarkObservations(user.orgId, requirement.productKey),
  );
  const showPositions = benchmark !== null && benchmark.confidence !== "insufficient";

  return (
    <div className="app-page">
      <div>
        <Link className="link-button" href="/app/requirements">
          ← All requirements
        </Link>
      </div>

      <PageHeader
        eyebrow="Requirement"
        title={requirement.title}
        description={`${requirement.productName} · ${requirement.quantity.toLocaleString("en-IN")} ${requirement.unit}${
          requirement.specs ? ` · ${requirement.specs}` : ""
        }`}
        actions={
          <>
            <Link className="btn btn-ghost" href={`/app/requirements/${requirement.id}/edit`}>
              Edit
            </Link>
            {nextStatuses(requirement.status).map((status) => (
              <ActionForm
                key={status}
                action={setRequirementStatus}
                submitLabel={statusActionLabel(status)}
                submitClassName={`btn btn-sm ${
                  status === "cancelled" || status === "closed" ? "btn-ghost" : ""
                }`}
                confirmSubmit={confirmFor(status)}
                inline
              >
                <input type="hidden" name="id" value={requirement.id} />
                <input type="hidden" name="status" value={status} />
              </ActionForm>
            ))}
          </>
        }
      />

      <Card className="card-tight">
        <div className="grid-4">
          <Fact label="Status">
            <StatusBadge status={requirement.status} />
          </Fact>
          <Fact label="Quantity">
            {requirement.quantity.toLocaleString("en-IN")} {requirement.unit}
          </Fact>
          <Fact label="Target price">
            {requirement.targetUnitPaise ? formatINR(requirement.targetUnitPaise) : "Not set"}
          </Fact>
          <Fact label="Maximum price">
            {requirement.maxUnitPaise ? formatINR(requirement.maxUnitPaise) : "Not set"}
          </Fact>
          <Fact label="Delivery by">{formatDate(requirement.deliveryBy)}</Fact>
          <Fact label="Delivery location">{requirement.deliveryLocation || "Not set"}</Fact>
          <Fact label="Created">{formatDateTime(requirement.createdAt)}</Fact>
          <Fact label="Product key">
            <span className="mono">{requirement.productKey}</span>
          </Fact>
        </div>
      </Card>

      <Card
        title="Price memory"
        description="Built from landed unit costs in this workspace for the same product key."
      >
        {quotes.length === 0 ? (
          <EmptyState
            title="No price evidence yet"
            description="Add the first supplier quote. After three quotes, ProcurePilot can show a typical range with confidence."
          />
        ) : benchmark ? (
          <>
            <div className="spread">
              <div>
                <p className="eyebrow">Typical landed unit range</p>
                <p style={{ fontSize: "1.5rem", fontFamily: "var(--font-serif-stack)" }}>
                  {formatINR(benchmark.p25)} – {formatINR(benchmark.p75)}
                </p>
              </div>
              <div className="row">
                <Badge
                  tone={
                    benchmark.confidence === "high"
                      ? "solid"
                      : benchmark.confidence === "medium"
                        ? "muted"
                        : "outline"
                  }
                >
                  {benchmark.confidence === "insufficient"
                    ? "Insufficient evidence"
                    : `${benchmark.confidence} confidence`}
                </Badge>
                <Badge tone="outline">
                  {benchmark.count} observation{benchmark.count === 1 ? "" : "s"}
                </Badge>
              </div>
            </div>

            <BenchmarkBar
              benchmark={benchmark}
              quotes={quotes.map((quote) => ({
                unitPaise: quote.landedUnitPaise,
                label: quote.supplierName,
              }))}
            />

            <div className="grid-4">
              <Fact label="Minimum">{formatINR(benchmark.min)}</Fact>
              <Fact label="Median">{formatINR(benchmark.median)}</Fact>
              <Fact label="Maximum">{formatINR(benchmark.max)}</Fact>
              <Fact label="Observed">
                {benchmark.firstDate
                  ? benchmark.firstDate.slice(0, 10) === benchmark.lastDate?.slice(0, 10)
                    ? formatDate(benchmark.firstDate)
                    : `${formatDate(benchmark.firstDate)} – ${formatDate(benchmark.lastDate)}`
                  : "—"}
              </Fact>
            </div>

            <SourceNote>
              {benchmark.confidence === "insufficient"
                ? `Only ${benchmark.count} observation${benchmark.count === 1 ? "" : "s"}. Add at least three quotes before treating this as a range.`
                : "Derived from your own recorded quotes, not a live market price. Confidence reflects sample size only."}
            </SourceNote>
          </>
        ) : null}
      </Card>

      <section className="stack">
        <div className="spread">
          <h2 style={{ fontSize: "1.35rem" }}>Quotes</h2>
          <span className="meta">
            {quotes.length} quote{quotes.length === 1 ? "" : "s"} · ranked by landed unit cost
          </span>
        </div>

        {quotes.length === 0 ? (
          <EmptyState
            title="No quotes recorded"
            description="Paste a supplier message or enter the numbers directly. Freight, packaging, and GST are kept explicit."
          />
        ) : (
          <>
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Supplier</th>
                    <th>Unit price</th>
                    <th>GST</th>
                    <th>Freight</th>
                    <th>Landed / unit</th>
                    <th>Landed total</th>
                    <th>Delivery</th>
                    {showPositions ? <th>Vs range</th> : null}
                  </tr>
                </thead>
                <tbody>
                  {quotes.map((quote, index) => (
                    <tr key={quote.id}>
                      <td className="num">{index + 1}</td>
                      <td>
                        <Link className="link" href={`/app/suppliers/${quote.supplierId}`}>
                          {quote.supplierName}
                        </Link>
                        <div className="row" style={{ gap: "0.35rem", marginTop: "0.2rem" }}>
                          {index === 0 ? <Badge tone="solid">Best landed</Badge> : null}
                          <span className="meta">
                            {quote.supplierVerification === "verified" ? "Verified" : "Unverified"}
                          </span>
                        </div>
                      </td>
                      <td className="num">{formatINR(quote.unitPricePaise)}</td>
                      <td className="num">
                        {formatINR(quote.gstPaise)}
                        <div className="meta">
                          {gstLabel(quote.gstRateBp)} {quote.gstIncluded ? "incl." : "extra"}
                        </div>
                      </td>
                      <td className="num">{formatINR(quote.transportPaise)}</td>
                      <td className="num">
                        <strong>{formatINR(quote.landedUnitPaise)}</strong>
                        <div className="meta">per {requirement.unit}</div>
                      </td>
                      <td className="num">{formatINR(quote.landedTotalPaise)}</td>
                      <td className="num">
                        {quote.deliveryDays ? `${quote.deliveryDays} days` : "—"}
                      </td>
                      {showPositions && benchmark ? (
                        <td>
                          <PositionBadge
                            position={classifyQuote(quote.landedUnitPaise, benchmark)}
                          />
                        </td>
                      ) : null}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="stack-sm">
              {quotes.map((quote) => (
                <details className="disclosure" key={`source-${quote.id}`}>
                  <summary>
                    <span>
                      {quote.supplierName} — source, terms, and assumptions
                    </span>
                  </summary>
                  <div className="stack-sm">
                    <div className="grid-2">
                      <Fact label="Payment terms">{quote.paymentTerms || "Not stated"}</Fact>
                      <Fact label="MOQ">
                        {quote.moq ? quote.moq.toLocaleString("en-IN") : "Not stated"}
                      </Fact>
                      <Fact label="Valid until">{formatDate(quote.validity)}</Fact>
                      <Fact label="Specification note">
                        {quote.specsNote || "None"}
                      </Fact>
                      <Fact label="Packaging">
                        {formatINR(quote.packagingPaise)}
                      </Fact>
                      <Fact label="Other charges">{formatINR(quote.otherPaise)}</Fact>
                    </div>
                    {quote.rawText ? (
                      <div>
                        <p className="label">Source message</p>
                        <pre
                          style={{
                            whiteSpace: "pre-wrap",
                            margin: 0,
                            padding: "0.75rem",
                            background: "var(--wash)",
                            borderRadius: "10px",
                            fontSize: "0.82rem",
                            fontFamily: "var(--font-sans-stack)",
                          }}
                        >
                          {quote.rawText}
                        </pre>
                      </div>
                    ) : (
                      <p className="meta">No source message was stored for this quote.</p>
                    )}
                  </div>
                </details>
              ))}
            </div>
          </>
        )}

        {suppliers.length === 0 ? (
          <EmptyState
            title="Add a supplier first"
            description="Quotes belong to a supplier. Add one to start recording offers."
            action={
              <Link className="btn btn-sm" href="/app/suppliers/new">
                Add supplier
              </Link>
            }
          />
        ) : (
          <details className="disclosure">
            <summary>Add a quote</summary>
            <QuoteComposer
              action={createQuote}
              requirementId={requirement.id}
              quantity={requirement.quantity}
              unit={requirement.unit}
              suppliers={suppliers.map((supplier) => ({
                id: supplier.id,
                name: supplier.name,
              }))}
            />
          </details>
        )}
      </section>

      <Card
        title="Supplier outreach"
        description="Draft a specific message, copy it into your channel, then record what happened. Nothing is sent automatically."
      >
        <div className="stack">
          {outreachRows.length === 0 ? (
            <p className="meta">No supplier has been contacted for this requirement yet.</p>
          ) : (
            outreachRows.map((row) => (
              <details className="disclosure" key={row.id}>
                <summary>
                  <span>
                    {row.supplierName}{" "}
                    <Badge
                      tone={
                        row.status === "responded"
                          ? "solid"
                          : row.status === "sent"
                            ? "muted"
                            : "outline"
                      }
                    >
                      {OUTREACH_STATUS_LABELS[row.status]}
                    </Badge>
                  </span>
                  <span className="meta">
                    {OUTREACH_CHANNEL_LABELS[row.channel]} · {formatDateTime(row.createdAt)}
                  </span>
                </summary>
                <div className="stack-sm">
                  <div className="row">
                    <CopyButton text={row.message} />
                    <span className="meta">
                      Sent {formatDateTime(row.sentAt)} · Responded{" "}
                      {formatDateTime(row.respondedAt)}
                    </span>
                  </div>
                  <ActionForm action={updateOutreach} submitLabel="Save status">
                    <input type="hidden" name="id" value={row.id} />
                    <Field label="Message" htmlFor={`message-${row.id}`}>
                      <textarea
                        className="textarea"
                        id={`message-${row.id}`}
                        name="message"
                        defaultValue={row.message}
                        readOnly={row.status !== "drafted"}
                        rows={5}
                      />
                    </Field>
                    <Field
                      label="Status"
                      htmlFor={`status-${row.id}`}
                      hint={
                        row.status === "drafted"
                          ? "Mark sent after you copy the message into your channel."
                          : "Messages are locked after sending to preserve the evidence trail."
                      }
                    >
                      <select
                        className="select"
                        id={`status-${row.id}`}
                        name="status"
                        defaultValue={row.status}
                      >
                        {nextOutreachStatuses(row.status).map((status) => (
                          <option key={status} value={status}>
                            {OUTREACH_STATUS_LABELS[status]}
                          </option>
                        ))}
                      </select>
                    </Field>
                  </ActionForm>
                </div>
              </details>
            ))
          )}

          {suppliers.length === 0 ? (
            <p className="meta">
              Add a supplier to draft outreach.{" "}
              <Link className="link" href="/app/suppliers/new">
                Add supplier
              </Link>
            </p>
          ) : availableSuppliers.length === 0 ? (
            <p className="meta">
              Every supplier in your directory already has an outreach thread for this
              requirement.
            </p>
          ) : (
            <div className="card card-tight" style={{ background: "var(--wash)" }}>
              <p className="eyebrow" style={{ marginBottom: "0.6rem" }}>
                Draft new outreach
              </p>
              <ActionForm action={draftOutreach} submitLabel="Draft message" className="stack-sm">
                <input type="hidden" name="requirementId" value={requirement.id} />
                <div className="field-grid">
                  <Field label="Supplier" htmlFor="outreachSupplier" required>
                    <select
                      className="select"
                      id="outreachSupplier"
                      name="supplierId"
                      required
                    >
                      {availableSuppliers.map((supplier) => (
                        <option key={supplier.id} value={supplier.id}>
                          {supplier.name}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label="Channel" htmlFor="channel" required>
                    <select className="select" id="channel" name="channel" defaultValue="whatsapp">
                      <option value="whatsapp">WhatsApp</option>
                      <option value="email">Email</option>
                      <option value="phone">Phone</option>
                    </select>
                  </Field>
                </div>
              </ActionForm>
            </div>
          )}
        </div>
      </Card>

      <Card title="Specifications and source">
        <div className="grid-2">
          <Fact label="Product">{requirement.productName}</Fact>
          <Fact label="Specifications">{requirement.specs || "Not specified"}</Fact>
          <Fact label="Quality requirements">
            {requirement.qualityNotes || "Not specified"}
          </Fact>
          <Fact label="Delivery">
            {formatDate(requirement.deliveryBy)}
            {requirement.deliveryLocation ? ` · ${requirement.deliveryLocation}` : ""}
          </Fact>
        </div>
        {requirement.rawText ? (
          <div style={{ marginTop: "1rem" }}>
            <p className="label">Original requirement</p>
            <pre
              style={{
                whiteSpace: "pre-wrap",
                margin: 0,
                padding: "0.75rem",
                background: "var(--wash)",
                borderRadius: "10px",
                fontSize: "0.82rem",
                fontFamily: "var(--font-sans-stack)",
              }}
            >
              {requirement.rawText}
            </pre>
          </div>
        ) : null}
      </Card>
    </div>
  );
}
