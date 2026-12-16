"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";

export function FluidNav({
  children, className, label,
}: {
  children: ReactNode;
  className: "nav" | "nav dock-links" | "view-links";
  label: string;
}) {
  const ref = useRef<HTMLElement>(null);

  useLayoutEffect(() => {
    const nav = ref.current!;
    const links = Array.from(nav.querySelectorAll("a, button"));
    const horizontal = className !== "nav";
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    let pointerLink: HTMLElement | null = null;
    let frame = 0;

    function place(link: HTMLElement, drift = 0) {
      if (!link.offsetWidth) {
        delete nav.dataset.positioned;
        return;
      }
      const x = link.offsetLeft + drift;
      const y = link.offsetTop;
      const height = link.offsetHeight;
      const width = link.offsetWidth;
      nav.style.setProperty(
        "--marker-transform",
        `translate3d(${x}px, ${y}px, 0)`,
      );
      nav.style.setProperty("--marker-height", `${height}px`);
      nav.style.setProperty("--marker-width", `${width}px`);
      if (!nav.hasAttribute("data-positioned")) nav.dataset.positioned = "";
    }

    function restore() {
      const target = nav.querySelector<HTMLElement>("a:focus-visible, button:focus-visible")
        ?? pointerLink ?? nav.querySelector<HTMLElement>('[aria-current="page"]');
      if (target) place(target);
      else delete nav.dataset.positioned;
    }

    function move(event: PointerEvent) {
      if (event.pointerType === "touch") return;
      const link = event.target instanceof Element ? event.target.closest<HTMLElement>("a, button") : null;
      const followPointer = horizontal && !reduced.matches;
      if (!link || (!followPointer && pointerLink === link)) return;
      pointerLink = link;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        if (!followPointer) return place(link);
        const rect = link.getBoundingClientRect();
        place(link, (event.clientX - rect.left - rect.width / 2) * 0.08);
      });
    }

    function reset() {
      cancelAnimationFrame(frame);
      pointerLink = null;
      restore();
    }

    function onFocus(event: FocusEvent) {
      if (event.target instanceof Element && event.target.matches(":focus-visible")) reset();
    }

    function onBlur() {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(restore);
    }

    const observer = new ResizeObserver(restore);
    reduced.addEventListener("change", reset);
    observer.observe(nav);
    links.forEach((link) => observer.observe(link));
    restore();
    nav.addEventListener("pointermove", move);
    nav.addEventListener("pointerleave", reset);
    nav.addEventListener("pointercancel", reset);
    nav.addEventListener("focusin", onFocus);
    nav.addEventListener("focusout", onBlur);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      reduced.removeEventListener("change", reset);
      nav.removeEventListener("pointermove", move);
      nav.removeEventListener("pointerleave", reset);
      nav.removeEventListener("pointercancel", reset);
      nav.removeEventListener("focusin", onFocus);
      nav.removeEventListener("focusout", onBlur);
    };
  }, [className, children]);

  return <nav ref={ref} className={className} aria-label={label}>{children}</nav>;
}
