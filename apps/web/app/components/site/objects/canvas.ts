"use client";
import { useEffect, useRef } from "react";

type Draw = (ctx: CanvasRenderingContext2D, width: number, seconds: number) => void;

/**
 * A canvas sized to its CSS box and the screen's pixel ratio (capped at 2), redrawn every frame
 * while on screen. `fps` throttles the loop. Reduced motion draws one still frame.
 */
export function useCanvasLoop(draw: Draw, { fps = 60 }: { fps?: number } = {}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const drawRef = useRef(draw);
  useEffect(() => {
    drawRef.current = draw;
  });

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const start = performance.now();
    let raf = 0;
    let visible = false;
    let last = 0;

    const render = (now: number) => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      drawRef.current(ctx, w, (now - start) / 1000);
    };
    const loop = (now: number) => {
      raf = 0;
      if (!visible) return;
      if (now - last >= 1000 / fps - 1) {
        last = now;
        render(now);
      }
      raf = requestAnimationFrame(loop);
    };

    const io = new IntersectionObserver(([entry]) => {
      visible = Boolean(entry?.isIntersecting);
      if (still) {
        if (visible) render(start);
        return;
      }
      if (visible && !raf) raf = requestAnimationFrame(loop);
    });
    io.observe(canvas);
    const ro = new ResizeObserver(() => render(still ? start : performance.now()));
    ro.observe(canvas);
    return () => {
      io.disconnect();
      ro.disconnect();
      cancelAnimationFrame(raf);
    };
  }, [fps]);

  return ref;
}
