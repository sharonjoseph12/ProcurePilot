import { getSessionUser } from "@/lib/session";
import { live, type LiveEvent } from "@/lib/live";

// Server-sent events: pushes "agent is thinking" / "updated" for the signed-in
// workspace so the Inbox reacts to WhatsApp replies without polling.
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const user = await getSessionUser();
  if (!user) return new Response("Unauthorized", { status: 401 });
  const encoder = new TextEncoder();
  let cleanup = () => {};
  const stream = new ReadableStream({
    start(controller) {
      const write = (text: string) => { try { controller.enqueue(encoder.encode(text)); } catch { cleanup(); } };
      const onEvent = (event: LiveEvent) => {
        if (event.orgId === user.orgId) write(`data: ${JSON.stringify({ id: event.id, state: event.state })}\n\n`);
      };
      const ping = setInterval(() => write(": ping\n\n"), 25000);
      live.on("event", onEvent);
      cleanup = () => { clearInterval(ping); live.off("event", onEvent); };
      request.signal.addEventListener("abort", () => { cleanup(); try { controller.close(); } catch { /* closed */ } });
      write("retry: 2000\n\n");
    },
    cancel() { cleanup(); },
  });
  return new Response(stream, {
    headers: { "Content-Type": "text/event-stream", "Cache-Control": "no-store, no-transform", Connection: "keep-alive", "X-Accel-Buffering": "no" },
  });
}
