"use server";

import { requireUser } from "@/lib/session";
import { transcribe } from "@/lib/voice";
import { consumeRateLimit } from "@/lib/rate-limit";

export async function readVoice(file: File, language: string, translate: boolean) {
  const user = await requireUser();
  if ((user.role !== "owner" && user.role !== "buyer") || process.env.LOCAL_AI !== "true") return { error: "Voice input unavailable." };
  if (!(file instanceof File) || file.size > 6000000) return { error: "Choose audio up to 6 MB." };
  if (!consumeRateLimit({ key: `voice:${user.orgId}:${user.id}`, limit: 6, windowMs: 60000 }).allowed)
    return { error: "Please wait a minute before another recording." };
  try {
    const text = await transcribe(Buffer.from(await file.arrayBuffer()), language, translate === true);
    if (text && text.length <= 4000) return { text };
  } catch {
    // Do not return process diagnostics or the recording to the browser.
  }
  return { error: "Could not read this recording. Check the voice setup, then retry with clear audio under 90 seconds." };
}
