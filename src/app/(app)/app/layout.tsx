import type { Metadata } from "next";
import { logout } from "@/app/actions/auth";
import { NavLinks } from "@/components/nav";
import { Logo } from "@/components/ui";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="spread">
          <Logo href="/app" />
          <span className="badge badge-outline">{user.role}</span>
        </div>
        <div className="org-chip">
          <span className="eyebrow">Workspace</span>
          <strong>{user.orgName}</strong>
        </div>
        <NavLinks />
        <div className="sidebar-foot">
          <div>
            <div style={{ fontWeight: 600, fontSize: "0.85rem" }}>{user.name}</div>
            <div className="meta" style={{ wordBreak: "break-all" }}>
              {user.email}
            </div>
          </div>
          <form action={logout}>
            <button className="link-button" type="submit">
              Sign out
            </button>
          </form>
        </div>
      </aside>
      <main id="main" className="app-main">
        {children}
      </main>
    </div>
  );
}
