"use client";

import { useState } from "react";

export function CopyButton({
  text,
  label = "Copy message",
}: {
  text: string;
  label?: string;
}) {
  const [copied, setCopied] = useState(false);
  const [failed, setFailed] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setFailed(false);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setFailed(true);
    }
  }

  return (
    <button className="btn btn-ghost btn-sm" type="button" onClick={copy}>
      {copied ? "Copied" : failed ? "Select and copy" : label}
    </button>
  );
}
