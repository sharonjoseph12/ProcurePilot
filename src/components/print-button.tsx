"use client";

export function PrintButton({ label = "Print / Save PDF", receipt = false }: { label?: string; receipt?: boolean }) {
  function print() {
    if (receipt) document.body.classList.add("printing-receipt");
    try {
      window.print();
    } finally {
      document.body.classList.remove("printing-receipt");
    }
  }
  return (
    <button className="btn btn-ghost btn-sm" type="button" onClick={print}>
      {label}
    </button>
  );
}
