"use client";

export function PrintButton({ label = "Print / Save PDF" }: { label?: string }) {
  return (
    <button
      className="btn btn-ghost btn-sm"
      type="button"
      onClick={() => window.print()}
    >
      {label}
    </button>
  );
}
