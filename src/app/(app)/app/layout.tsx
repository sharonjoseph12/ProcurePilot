import type { Metadata } from "next";
import { logout } from "@/app/actions/auth";
import { MobileWorkspaceNav, NavLinks } from "@/components/nav";
import { Logo } from "@/components/ui";
import { MailSync } from "@/components/mail-sync";
import { LiveEvents } from "@/components/live-events";
import { purchases } from "@/lib/buying-store";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const rows = purchases(user.orgId);
  const unreadInboxCount = rows.filter(r => ["decision", "pay"].includes(r.data.phase)).length;
  // Gmail is checked by the browser; WhatsApp replies are pushed by webhook.
  const sync = user.role !== "viewer" && rows.some(r => r.data.channel !== "whatsapp" && r.creator === user.id
    && ["approved", "quote", "method"].includes(r.data.phase));

  const account = (
    <div className="sidebar-foot">
      <div className="workspace-account">
        <strong>{user.name}</strong>
        {user.email.endsWith("@example.invalid") ? null : (
          <span className="meta">{user.email}</span>
        )}
      </div>
      <form action={logout}>
        <button className="link-button" type="submit">Sign out</button>
      </form>
    </div>
  );

  return (
    <div className="app-shell">
      <header className="workspace-top">
        <Logo href="/app" />
        <div className="workspace-identity">
          <strong>{user.orgName}</strong>
          <span className="meta">{user.role}</span>
        </div>
        {account}
      </header>
      <div className="workspace-dock">
        <NavLinks unreadInboxCount={unreadInboxCount} />
      </div>
      <MobileWorkspaceNav
        logo={<Logo href="/app" />}
        account={account}
        workspace={user.orgName}
        unreadInboxCount={unreadInboxCount}
      />
      <main id="main" className="app-main" tabIndex={-1}>
        <LiveEvents />
        {sync && <MailSync />}
        {children}
      </main>
    </div>
  );
}
