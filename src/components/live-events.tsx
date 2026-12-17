"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { setThinking } from "./live-store";

// Listens for real-time agent events (WhatsApp replies) and refreshes the page
// the moment the agent has answered. EventSource reconnects by itself.
export function LiveEvents() {
  const router = useRouter();
  useEffect(() => {
    const source = new EventSource("/api/events");
    source.onmessage = message => {
      try {
        const event = JSON.parse(message.data) as { id: string; state: "thinking" | "updated" };
        setThinking(event.id, event.state === "thinking");
        if (event.state === "updated") router.refresh();
      } catch { /* Ignore malformed events. */ }
    };
    return () => source.close();
  }, [router]);
  return null;
}
