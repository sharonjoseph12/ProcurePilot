import { expect, it, vi } from "vitest";
import { contactHref } from "@/lib/contact";

it("opens one encoded draft, including line breaks and special characters", () => {
  const message = "Quote ₹90 & GST?\nFreight #4";
  const wa = new URL(contactHref("whatsapp", "09876543210", message, "")!);
  expect(wa.pathname).toBe("/919876543210");
  expect(wa.searchParams.get("text")).toBe(message);
  const email = new URL(contactHref("email", "buyer+one@example.test", message, "Purchase\norder")!);
  expect(email.searchParams.get("body")).toBe(message);
  expect(email.searchParams.get("subject")).toBe("Purchase order");
  expect(contactHref("phone", "9876543210", "Private notes", "")).toBe("tel:+919876543210");
});

it("rejects ambiguous recipients", () => {
  expect(contactHref("email", "a@example.test?cc=b@example.test", "", "")).toBeNull();
  expect(contactHref("whatsapp", "contact 9876543210", "", "")).toBeNull();
});

it("requires an HTTPS origin before offering a webhook URL", async () => {
  const { inboundEndpoint } = await import("@/lib/channels");
  for (const url of ["", "https://localhost", "https://127.0.0.1", "http://shop.example", "https://user:pass@shop.example", "https://shop.example/path"]) {
    expect(inboundEndpoint(url)).toBeNull();
  }
  expect(inboundEndpoint("https://shop.example/")).toBe("https://shop.example/api/webhooks/inbound");
});

it("limits provider visibility and dispatch to the configured workspace", async () => {
  const { getChannelStatus, sendChannelDispatch } = await import("@/lib/channels");
  try {
    vi.stubEnv("WHATSAPP_ORG_ID", "company");
    vi.stubEnv("WHATSAPP_PHONE_NUMBER_ID", "12345");
    vi.stubEnv("WHATSAPP_ACCESS_TOKEN", "test");
    vi.stubEnv("RESEND_INBOUND_ORG_ID", "company");
    vi.stubEnv("RESEND_API_KEY", "test");
    vi.stubEnv("EMAIL_FROM", "buyer@example.test");
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    for (const channel of ["whatsapp", "email"] as const) {
      expect(getChannelStatus("company")[channel].configured).toBe(true);
      expect(getChannelStatus("another")[channel].configured).toBe(false);
      expect(await sendChannelDispatch({
        orgId: "another", channel, recipient: channel === "whatsapp" ? "9876543210" : "sales@example.test", body: "Question",
      })).toMatchObject({ ok: false });
    }
    expect(fetch).not.toHaveBeenCalled();
  } finally {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  }
});
