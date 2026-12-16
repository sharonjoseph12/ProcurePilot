"use client";

import * as Sheet from "@radix-ui/react-dialog";
import Link from "next/link";
import { FluidNav } from "./fluid-nav";
import { useEffect, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/app", label: "Overview", icon: "grid" },
  { href: "/app/inbox", label: "Inbox", icon: "inbox" },
  { href: "/app/requirements", label: "Requirements", icon: "list" },
  { href: "/app/negotiations", label: "Negotiations", icon: "scale" },
  { href: "/app/orders", label: "Orders", icon: "box" },
  { href: "/app/suppliers", label: "Suppliers", icon: "users" },
  { href: "/app/audit", label: "Activity", icon: "clock" },
  { href: "/app/settings", label: "Settings", icon: "sliders" },
] as const;

function Icon({ name }: { name: (typeof LINKS)[number]["icon"] }) {
  const common = {
    className: "nav-icon",
    viewBox: "0 0 24 24",
    "aria-hidden": true,
  } as const;

  if (name === "grid") {
    return (
      <svg {...common}>
        <rect x="3" y="3" width="7" height="7" rx="1.5" />
        <rect x="14" y="3" width="7" height="7" rx="1.5" />
        <rect x="3" y="14" width="7" height="7" rx="1.5" />
        <rect x="14" y="14" width="7" height="7" rx="1.5" />
      </svg>
    );
  }
  if (name === "list") {
    return (
      <svg {...common}>
        <path d="M8 6h13M8 12h13M8 18h13" />
        <circle cx="3.5" cy="6" r="1" />
        <circle cx="3.5" cy="12" r="1" />
        <circle cx="3.5" cy="18" r="1" />
      </svg>
    );
  }
  if (name === "scale") {
    return (
      <svg {...common}>
        <path d="M12 4v16M6 20h12M4 8h16" />
        <path d="M6 8l-2 5h4l-2-5zM18 8l-2 5h4l-2-5z" />
      </svg>
    );
  }
  if (name === "box") {
    return (
      <svg {...common}>
        <path d="M4 7.5L12 3l8 4.5v9L12 21l-8-4.5v-9z" />
        <path d="M4 7.5L12 12l8-4.5M12 12v9" />
      </svg>
    );
  }
  if (name === "users") {
    return (
      <svg {...common}>
        <circle cx="9" cy="8" r="3" />
        <path d="M3 20a6 6 0 0 1 12 0" />
        <path d="M16 5.5a3 3 0 0 1 0 5.8M17.5 14.5A5 5 0 0 1 21 20" />
      </svg>
    );
  }
  if (name === "clock") {
    return (
      <svg {...common}>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7v5l3 2" />
      </svg>
    );
  }
  if (name === "inbox") {
    return (
      <svg {...common}>
        <rect x="3" y="5" width="18" height="14" rx="2" />
        <path d="M3 7l9 6 9-6" />
      </svg>
    );
  }
  return (
    <svg {...common}>
      <path d="M4 7h10M18 7h2M4 17h2M10 17h10" />
      <circle cx="16" cy="7" r="2" />
      <circle cx="8" cy="17" r="2" />
    </svg>
  );
}

export function NavLinks({
  unreadInboxCount = 0,
  inSheet = false,
}: { unreadInboxCount?: number; inSheet?: boolean }) {
  const pathname = usePathname();

  return (
    <FluidNav className={inSheet ? "nav" : "nav dock-links"} label={inSheet ? "All workspace pages" : "Workspace"}>
      {LINKS.map((link) => {
        const active =
          link.href === "/app"
            ? pathname === "/app"
            : pathname === link.href || pathname.startsWith(`${link.href}/`);
        const item = (
          <Link
            key={link.href}
            className="nav-link"
            href={link.href}
            title={link.label}
            aria-current={active ? "page" : undefined}
          >
            <Icon name={link.icon} />
            <span className="nav-label">{link.label}</span>
            {link.href === "/app/inbox" && unreadInboxCount > 0 ? (
              <span className="badge badge-solid" aria-label={`${unreadInboxCount} unread`}>
                {unreadInboxCount}
              </span>
            ) : null}
          </Link>
        );
        return inSheet ? <Sheet.Close key={link.href} asChild>{item}</Sheet.Close> : item;
      })}
    </FluidNav>
  );
}


export function MobileWorkspaceNav({
  logo,
  account,
  workspace,
  unreadInboxCount,
}: { logo: ReactNode; account: ReactNode; workspace: string; unreadInboxCount: number }) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 761px)");
    function closeOnDesktop() {
      if (desktop.matches) setOpen(false);
    }
    desktop.addEventListener("change", closeOnDesktop);
    return () => desktop.removeEventListener("change", closeOnDesktop);
  }, []);

  return (
    <header className="mobile-workspace">
      {logo}
      <Sheet.Root open={open} onOpenChange={setOpen}>
        <Sheet.Trigger asChild>
          <button type="button" className="btn btn-ghost btn-sm workspace-menu-trigger">
            <svg className="nav-icon" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M4 7h16M4 12h16M4 17h16" />
            </svg>
            Menu
            {unreadInboxCount > 0 ? (
              <span className="badge badge-solid" aria-label={`${unreadInboxCount} unread inbox items`}>
                {unreadInboxCount}
              </span>
            ) : null}
          </button>
        </Sheet.Trigger>
        <Sheet.Portal>
          <Sheet.Overlay className="sheet-overlay data-[state=open]:animate-in data-[state=closed]:animate-out fade-in fade-out" />
          <Sheet.Content
            className="workspace-sheet data-[state=open]:animate-in data-[state=closed]:animate-out slide-in-from-right-full slide-out-to-right-full"
            aria-describedby={undefined}
          >
            <div className="spread sheet-heading">
              <Sheet.Title className="sheet-title">{workspace}</Sheet.Title>
              <Sheet.Close type="button" className="btn btn-ghost btn-sm sheet-close" aria-label="Close menu">
                <svg className="nav-icon" viewBox="0 0 24 24" aria-hidden="true">
                  <path d="m6 6 12 12M18 6 6 18" />
                </svg>
              </Sheet.Close>
            </div>
            <NavLinks unreadInboxCount={unreadInboxCount} inSheet />
            {account}
          </Sheet.Content>
        </Sheet.Portal>
      </Sheet.Root>
    </header>
  );
}
