"use client";

import { useSyncExternalStore } from "react";

// Which requests the agent is working on right now. Email: the whole Gmail
// check. WhatsApp: per request, pushed from the server as it happens.
let emailSyncing = false;
let thinking = new Set<string>();
let version = 0;
const listeners = new Set<() => void>();
const notify = () => { version++; listeners.forEach(listener => listener()); };

export function setEmailSyncing(value: boolean) { emailSyncing = value; notify(); }
export function setThinking(id: string, value: boolean) {
  thinking = new Set(thinking);
  if (value) thinking.add(id); else thinking.delete(id);
  notify();
}

export function useAgentThinking(id: string, channel: "email" | "whatsapp") {
  useSyncExternalStore(
    listener => { listeners.add(listener); return () => { listeners.delete(listener); }; },
    () => version,
    () => 0,
  );
  return thinking.has(id) || (channel === "email" && emailSyncing);
}
