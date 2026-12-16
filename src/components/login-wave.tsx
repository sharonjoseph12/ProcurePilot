"use client";

import { usePathname } from "next/navigation";
import { useLayoutEffect, useRef } from "react";

export function rowOffsets(rows: number) {
  const phase = Math.random() * Math.PI * 2;
  const raw = Array.from({ length: rows }, (_, i) => Math.sin(phase + i * 0.13));
  const lo = Math.min(...raw);
  const hi = Math.max(...raw);
  return raw.map((value) => hi === lo ? 0.5 : (value - lo) / (hi - lo));
}

export function revealWorkspace(layer: HTMLElement) {
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  if (reduced.matches) return;

  // Join the row offsets into one continuous edge and move it as a single layer.
  const offsets = rowOffsets(48);
  const edge = offsets.map((offset, i) =>
    `${(1 - offset) * 12}% ${i * 100 / (offsets.length - 1)}%`,
  );
  layer.dataset.revealing = "";
  layer.style.clipPath = `polygon(100% 0, ${edge.join(", ")}, 100% 100%)`;
  function stop() {
    reduced.removeEventListener("change", stop);
    layer.removeEventListener("animationend", stop);
    layer.removeEventListener("animationcancel", stop);
    delete layer.dataset.revealing;
    layer.style.removeProperty("clip-path");
  }
  reduced.addEventListener("change", stop);
  layer.addEventListener("animationend", stop);
  layer.addEventListener("animationcancel", stop);
  return stop;
}

export function LoginWave() {
  const pathname = usePathname();
  const previous = useRef(pathname);
  const curtain = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const signedIn = previous.current === "/login" && pathname.startsWith("/app");
    previous.current = pathname;
    if (signedIn && curtain.current) return revealWorkspace(curtain.current);
  }, [pathname]);

  return <div ref={curtain} className="login-wave" aria-hidden="true" />;
}
