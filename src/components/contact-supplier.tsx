import Link from "next/link";
import { contactHref } from "@/lib/contact";
import type { OutreachChannel } from "@/lib/db/schema";

export function ContactSupplier({ channel, address, supplierId, message, subject }: {
  channel: OutreachChannel; address: string; supplierId: string; message: string; subject: string;
}) {
  const href = contactHref(channel, address, message, subject);
  if (!href) return <Link className="link-button" href={`/app/suppliers/${supplierId}`}>
    Check supplier {channel === "email" ? "email" : "phone"}
  </Link>;
  return <a href={href} target="_blank" rel="noopener noreferrer" className="btn btn-ghost btn-sm">
    {channel === "phone" ? "Call" : channel === "email" ? "Open email draft" : "Open WhatsApp"} · {address}
  </a>;
}
