export type GmailPart = {
  mimeType?: string; filename?: string;
  body?: { data?: string };
  headers?: { name: string; value: string }[];
  parts?: GmailPart[];
};
export type GmailMessage = { id: string; internalDate: string; payload: GmailPart };
export function mailSummary(message: GmailMessage) {
  const header = (name: string) => message.payload.headers?.find(h => h.name.toLowerCase() === name)?.value.trim() ?? "";
  const from = header("from");
  const address = (from.match(/<([^<>]+)>$/)?.[1] ?? from).trim().toLowerCase();
  return { id: message.id, from, subject: header("subject"), received: new Date(Number(message.internalDate)).toISOString(),
    address: /^[^\s<>,@]+@[^\s<>,@]+$/.test(address) ? address : null };
}

export function mailText(part: GmailPart): string {
  if (part.filename || part.mimeType === "message/rfc822") return "";
  if (part.mimeType === "text/plain" && part.body?.data)
    return Buffer.from(part.body.data, "base64url").toString("utf8").trim();
  for (const child of part.parts ?? []) {
    const text = mailText(child);
    if (text) return text;
  }
  return "";
}
