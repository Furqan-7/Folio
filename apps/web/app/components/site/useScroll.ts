"use client";
import { type RefObject, useEffect, useState } from "react";

/**
 * 0 → 1 as an element moves up the viewport. `from`/`to` are fractions of the viewport height.
 * - Default: 0 while the top is below from × vh, 1 once the top reaches to × vh.
 * - through: from the top reaching `from` until the bottom reaches `from` (tall lists).
 * Reduced motion gets 1: everything shows finished.
 */
export function useScrollProgress(ref: RefObject<Element | null>, { from = 0.85, to = 0.4, through = false } = {}) {
  const [p, setP] = useState(0);
  useEffect(() => {
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0;
    const update = () => {
      raf = 0;
      const el = ref.current;
      if (!el) return;
      if (still) return setP(1);
      const r = el.getBoundingClientRect();
      const vh = window.innerHeight;
      const raw = through ? (vh * from - r.top) / Math.max(1, r.height) : (vh * from - r.top) / (vh * (from - to));
      setP(Math.min(1, Math.max(0, raw)));
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    raf = requestAnimationFrame(update);
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [ref, from, to, through]);
  return p;
}
