"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/app", label: "Overview", icon: "grid" },
  { href: "/app/requirements", label: "Requirements", icon: "list" },
  { href: "/app/negotiations", label: "Negotiations", icon: "scale" },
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
  return (
    <svg {...common}>
      <path d="M4 7h10M18 7h2M4 17h2M10 17h10" />
      <circle cx="16" cy="7" r="2" />
      <circle cx="8" cy="17" r="2" />
    </svg>
  );
}

export function NavLinks() {
  const pathname = usePathname();

  return (
    <nav className="nav" aria-label="Workspace">
      {LINKS.map((link) => {
        const active =
          link.href === "/app"
            ? pathname === "/app"
            : pathname === link.href || pathname.startsWith(`${link.href}/`);
        return (
          <Link
            key={link.href}
            className="nav-link"
            href={link.href}
            aria-current={active ? "page" : undefined}
          >
            <Icon name={link.icon} />
            {link.label}
          </Link>
        );
      })}
    </nav>
  );
}
