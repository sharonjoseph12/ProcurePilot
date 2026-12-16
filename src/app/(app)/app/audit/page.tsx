import type { Metadata } from "next";
import { EmptyState, PageHeader } from "@/components/ui";
import { formatDateTime } from "@/lib/format";
import { getAuditLog } from "@/lib/queries";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = { title: "Activity" };

function label(action: string): string {
  const [entity, verb] = action.split(".");
  return `${(verb ?? action).replaceAll("_", " ")} ${entity ?? ""}`.trim();
}

export default async function AuditPage() {
  const user = await requireUser();
  const entries = getAuditLog(user.orgId);

  return (
    <div className="app-page">
      <PageHeader
        title="Activity"
        description="Append-only record of authentication and procurement changes in this workspace."
      />

      {entries.length === 0 ? (
        <EmptyState
          title="No activity yet"
          description="Creating a supplier or requirement writes the first entry."
        />
      ) : (
        <div className="table-wrap">
          <table className="table record-table">
            <thead>
              <tr>
                <th>Time</th>
                <th>Actor</th>
                <th>Action</th>
                <th>Entity</th>
                <th>Detail</th>
              </tr>
            </thead>
            <tbody>
              {entries.map((entry) => (
                <tr key={entry.id}>
                  <td data-label="Time" className="num">{formatDateTime(entry.createdAt)}</td>
                  <td data-label="Actor">{entry.userName}</td>
                  <td data-label="Action">{label(entry.action)}</td>
                  <td data-label="Entity">
                    {entry.entityType}
                    <div className="meta mono">{entry.entityId.slice(0, 8)}</div>
                  </td>
                  <td data-label="Detail">
                    {entry.detail === "{}" ? (
                      <span className="meta">—</span>
                    ) : (
                      <details>
                        <summary className="link-button">View</summary>
                        <pre
                          style={{
                            whiteSpace: "pre-wrap",
                            margin: "0.4rem 0 0",
                            fontSize: "0.75rem",
                            maxWidth: "22rem",
                          }}
                        >
                          {entry.detail}
                        </pre>
                      </details>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
