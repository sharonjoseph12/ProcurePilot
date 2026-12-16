import { normalizePhoneNumber } from "./channels";

export function contactHref(channel: "whatsapp" | "email" | "phone", recipient: string, message: string, subject: string) {
  const address = recipient.trim();
  if (channel === "email") {
    if (!/^[^\s@,;?&#%]+@[^\s@,;?&#%]+\.[^\s@,;?&#%]+$/.test(address)) return null;
    const title = subject.replace(/[\r\n]+/g, " ");
    return `mailto:${encodeURIComponent(address).replace("%40", "@")}?subject=${encodeURIComponent(title)}&body=${encodeURIComponent(message)}`;
  }
  if (!/^\+?[\d ().-]+$/.test(address)) return null;
  const digits = normalizePhoneNumber(address);
  if (!digits) return null;
  return channel === "phone" ? `tel:+${digits}` : `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}
