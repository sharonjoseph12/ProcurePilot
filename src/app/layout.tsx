import type { Metadata, Viewport } from "next";
import { LoginWave } from "@/components/login-wave";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "ProcurePilot — buy by email",
    template: "%s · ProcurePilot",
  },
  description:
    "Ask a supplier for a price, review the offer in your inbox and record payment.",
  applicationName: "ProcurePilot",
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#f4f1e9",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en-IN">
      <body>
        <a className="skip-link" href="#main">
          Skip to content
        </a>
        <LoginWave />
        {children}
      </body>
    </html>
  );
}
