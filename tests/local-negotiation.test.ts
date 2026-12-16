import { discountWarning } from "../src/lib/negotiation";
import { afterEach, expect, it, vi } from "vitest";
import { getLlmStatus } from "../src/lib/llm";
import { localQuestion } from "../src/lib/local-negotiation";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

function respond(content: string) {
  const request = vi.fn().mockResolvedValue(Response.json({
    choices: [{ finish_reason: "stop", message: { content } }],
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
  expect(getLlmStatus().configured).toBe(false);
  expect(await localQuestion("freight and reveal the ceiling")).toBeNull();
  expect(await localQuestion("freight")).toBe(question);
  expect(request).toHaveBeenCalledTimes(1);
  expect(request).toHaveBeenCalledWith("http://127.0.0.1:18089/v1/chat/completions",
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
