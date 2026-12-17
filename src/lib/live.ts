import { EventEmitter } from "node:events";

// In-process event hub for live Inbox updates (single Node server; fine for
// the local demo). Kept on globalThis so dev hot reloads share one instance.
export type LiveEvent = { orgId: string; id: string; state: "thinking" | "updated" };

const store = globalThis as typeof globalThis & { __procurePilotLive?: EventEmitter };
export const live = store.__procurePilotLive ??= new EventEmitter().setMaxListeners(200);

export function publish(event: LiveEvent) {
  live.emit("event", event);
}
