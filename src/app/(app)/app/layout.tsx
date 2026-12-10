import type { Metadata } from "next";
import { logout } from "@/app/actions/auth";
import { MobileWorkspaceNav, NavLinks } from "@/components/nav";
import { Logo } from "@/components/ui";
import { getUnreadNotificationCount } from "@/lib/queries";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const unreadInboxCount = getUnreadNotificationCount(user.orgId, user.role);

  const account = (
    <div className="sidebar-foot">
      <div className="workspace-account">
        <strong>{user.name}</strong>
        <span className="meta">{user.email}</span>
      </div>
      <form action={logout}>
        <button className="link-button" type="submit">Sign out</button>
      </form>
    </div>
  );

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <Logo href="/app" />
        <div className="org-chip">
          <strong>{user.orgName}</strong>
          <span className="workspace-role">{user.role}</span>
        </div>
        <NavLinks unreadInboxCount={unreadInboxCount} />
        {account}
      </aside>
      <MobileWorkspaceNav
        logo={<Logo href="/app" />}
        account={account}
        workspace={user.orgName}
        unreadInboxCount={unreadInboxCount}
      />
      <main id="main" className="app-main" tabIndex={-1}>
        {children}
      </main>
    </div>
  );
}
