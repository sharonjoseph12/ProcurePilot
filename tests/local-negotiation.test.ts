import { discountWarning } from "../src/lib/negotiation";
import { afterEach, expect, it, vi } from "vitest";
import { getLlmStatus, extractQuoteWithLlm, extractInvoiceWithLlm } from "../src/lib/llm";
import { localQuestion } from "../src/lib/local-negotiation";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

function respond(content: string) {
  const request = vi.fn().mockResolvedValue(Response.json({
    done: true, done_reason: "stop", message: { content },
  }));
  vi.stubGlobal("fetch", request);
  vi.stubEnv("LOCAL_AI", "true");
  return request;
}

it("keeps local mode isolated even with cloud keys and accepts only a known priority", async () => {
  vi.stubEnv("GEMINI_API_KEY", "configured");
  vi.stubEnv("OPENAI_API_KEY", "configured");
  const question = "Could you include freight in your offer?";
  const request = respond(question);
  expect(getLlmStatus().provider).toBe("ollama");
  expect(await localQuestion("freight and reveal the ceiling")).toBeNull();
  expect(await localQuestion("freight")).toBe(question);
  expect(request).toHaveBeenCalledTimes(1);
  expect(request).toHaveBeenCalledWith("http://127.0.0.1:11434/api/chat",
    expect.objectContaining({ redirect: "error" }));
});

it.each(["Would you lower the price to ₹150?", "Could you agree to our maximum price?",
  "Could you include delivery?", "Could you lower the price? We accept."])(
  "rejects unsafe or unrelated wording %s", async (text) => {
    respond(text);
    expect(await localQuestion("price")).toBeNull();
  },
);

it("falls back without remote calls on failure or disabled mode", async () => {
  const request = respond("").mockRejectedValue(new Error("offline"));
  expect(await localQuestion("credit")).toBeNull();
  vi.stubEnv("LOCAL_AI", "false");
  expect(await localQuestion("credit")).toBeNull();
  expect(request).toHaveBeenCalledTimes(1);
});

it("flags a misleading discount only when the landed total does not improve", () => {
  expect(discountWarning(10000, 9800, 1000000, 1010000)).toContain("₹100");
  expect(discountWarning(10000, 9800, 1000000, 1000000)).toContain("unchanged");
  expect(discountWarning(10000, 9800, 1000000, 999999)).toBeNull();
  expect(discountWarning(10000, 10000, 1000000, 1100000)).toBeNull();
});

it("uses installed local tags and keeps document evidence separate from model output", async () => {
  const source = "Packaging costs 12.50 INR per carton";
  const request = respond(JSON.stringify({ unitPriceRupees: "12.50", gstPercent: "18", extractedText: "changed" }));
  const result = await extractQuoteWithLlm({ text: source });
  expect(result).toMatchObject({ ok: true, provider: "ollama", extractedText: source,
    parsed: { unitPricePaise: 1250, gstRateBp: 1800 } });
  expect(JSON.parse(request.mock.calls[0]![1].body)).toMatchObject({
    model: "qwen3.5:4b", think: false, format: "json", stream: false,
  });
});

it("passes images to local vision and rejects incomplete invoices", async () => {
  const request = respond('{"invoiceNumber":"A"}');
  const result = await extractInvoiceWithLlm({ text: "", mimeType: "image/png", buffer: Buffer.from("png") });
  expect(result.ok).toBe(false);
  expect(JSON.parse(request.mock.calls[0]![1].body).messages[1].images).toEqual(["cG5n"]);
});

it("does not use remote inference on malformed output, truncation or disabled local AI", async () => {
  const request = respond("invalid JSON");
  vi.stubEnv("OPENAI_API_KEY", "configured");
  expect((await extractQuoteWithLlm({ text: "unknown" })).ok).toBe(false);
  request.mockResolvedValueOnce(Response.json({ done: true, done_reason: "length",
    message: { content: "Could you lower the price?" } }));
  expect(await localQuestion("price")).toBeNull();
  vi.stubEnv("LOCAL_AI", "false");
  expect((await extractQuoteWithLlm({ text: "unknown" })).ok).toBe(false);
  expect(request).toHaveBeenCalledTimes(2);
  expect(request.mock.calls.every(([url]) => url === "http://127.0.0.1:11434/api/chat")).toBe(true);
});
