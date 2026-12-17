// Only these installed local tags may receive procurement data. Ollama also
// exposes cloud models through localhost, so never accept a caller-supplied tag.
export const models = { negotiation: "qwen2.5:7b", documents: "qwen3.5:4b" } as const;
const url = "http://127.0.0.1:11434/api";

export async function installedModels(): Promise<Set<string> | null> {
  if (process.env.LOCAL_AI !== "true") return null;
  try {
    const response = await fetch(url + "/tags", {
      cache: "no-store", redirect: "error", signal: AbortSignal.timeout(2000),
    });
    if (!response.ok) return null;
    return new Set((await response.json()).models.map((model: { name: string }) => model.name));
  } catch {
    return null;
  }
}

export async function ollamaChat(task: keyof typeof models, system: string, content: string, image?: Buffer): Promise<string | null> {
  if (process.env.LOCAL_AI !== "true") return null;
  const json = task === "documents";
  try {
    const response = await fetch(url + "/chat", {
      method: "POST", headers: { "Content-Type": "application/json" },
      cache: "no-store", redirect: "error", signal: AbortSignal.timeout(json ? 60000 : 20000),
      body: JSON.stringify({
        // Stay loaded between supplier replies; a cold load costs ~2s per call.
        model: models[task], stream: false, keep_alive: "30m",
        ...(json ? { think: false, format: "json" } : {}),
        messages: [
          { role: "system", content: system },
          { role: "user", content, ...(image ? { images: [image.toString("base64")] } : {}) },
        ],
        options: { temperature: 0, num_ctx: json ? 8192 : 2048, num_predict: json ? 1024 : 56 },
      }),
    });
    if (!response.ok) return null;
    const result = await response.json();
    return result.done === true && result.done_reason === "stop" && typeof result.message?.content === "string"
      ? result.message.content.trim() : null;
  } catch {
    return null;
  }
}

/** Loads a model into memory (no-op if already loaded) without generating. */
export async function warmModel(task: keyof typeof models) {
  if (process.env.LOCAL_AI !== "true") return;
  try {
    await fetch(url + "/generate", {
      method: "POST", headers: { "Content-Type": "application/json" }, cache: "no-store", redirect: "error",
      body: JSON.stringify({ model: models[task], keep_alive: "30m", options: { num_ctx: 8192 } }),
      signal: AbortSignal.timeout(30000),
    });
  } catch { /* Best effort only. */ }
}
