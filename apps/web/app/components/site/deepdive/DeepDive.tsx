"use client";
import { useEffect, useId, useRef, useState } from "react";
import { r2 } from "../objects/dither";
import { Eyebrow, delay, reveal } from "../ui";
import { ROWS, STAGE_BG } from "./Mockups";

/** The reader's eye line: the snake line's tip follows this height in the viewport. */
const EYE = 0.62;

interface Geometry {
  d: string;
  width: number;
  height: number;
  /** Points along the path, y always increasing, with the path length at each. */
  samples: { x: number; y: number; len: number }[];
  total: number;
  panelTops: number[];
}

function bezier(p0: number, p1: number, p2: number, p3: number, t: number) {
  const u = 1 - t;
  return u * u * u * p0 + 3 * u * u * t * p1 + 3 * u * t * t * p2 + t * t * t * p3;
}

/** Builds the path down the middle of each panel, with an S-curve to the next, and samples it. */
function measure(root: HTMLElement, panels: HTMLElement[]): Geometry {
  const rb = root.getBoundingClientRect();
  const boxes = panels.map((p) => {
    const b = p.getBoundingClientRect();
    return { x: b.left - rb.left + b.width / 2, top: b.top - rb.top, bottom: b.bottom - rb.top };
  });
  const samples: Geometry["samples"] = [];
  let len = 0;
  const push = (x: number, y: number) => {
    const prev = samples.at(-1);
    if (prev) len += Math.hypot(x - prev.x, y - prev.y);
    samples.push({ x, y, len });
  };
  const first = boxes[0]!;
  let d = `M ${r2(first.x)} ${r2(first.top - 48)}`;
  push(first.x, first.top - 48);
  boxes.forEach((b, i) => {
    d += ` L ${r2(b.x)} ${r2(b.bottom)}`;
    push(b.x, b.bottom);
    const n = boxes[i + 1];
    if (!n) return;
    const mid = (b.bottom + n.top) / 2;
    d += ` C ${r2(b.x)} ${r2(mid)} ${r2(n.x)} ${r2(mid)} ${r2(n.x)} ${r2(n.top)}`;
    for (let k = 1; k <= 48; k++) {
      const t = k / 48;
      push(bezier(b.x, b.x, n.x, n.x, t), bezier(b.bottom, mid, mid, n.top, t));
    }
  });
  const last = boxes.at(-1)!;
  d += ` L ${r2(last.x)} ${r2(last.bottom + 48)}`;
  push(last.x, last.bottom + 48);
  return { d, width: rb.width, height: rb.height, samples, total: len, panelTops: boxes.map((b) => b.top) };
}

/** Path length at which the path reaches height y. */
function lengthAtY(samples: Geometry["samples"], y: number) {
  if (y <= samples[0]!.y) return 0;
  const last = samples.at(-1)!;
  if (y >= last.y) return last.len;
  let lo = 0;
  let hi = samples.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (samples[mid]!.y < y) lo = mid;
    else hi = mid;
  }
  const a = samples[lo]!;
  const b = samples[hi]!;
  const t = b.y === a.y ? 0 : (y - a.y) / (b.y - a.y);
  return a.len + (b.len - a.len) * t;
}

function pointAt(samples: Geometry["samples"], len: number) {
  const i = samples.findIndex((s) => s.len >= len);
  if (i <= 0) return samples[Math.max(0, i)]!;
  const a = samples[i - 1]!;
  const b = samples[i]!;
  const t = (len - a.len) / Math.max(0.0001, b.len - a.len);
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}

export function DeepDive() {
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const root = useRef<HTMLDivElement>(null);
  const panels = useRef<(HTMLDivElement | null)[]>([]);
  const [geo, setGeo] = useState<Geometry | null>(null);
  const [tip, setTip] = useState(0);
  const [still, setStill] = useState(false);

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let g: Geometry | null = null;
    let raf = 0;
    const update = () => {
      raf = 0;
      if (!g) return;
      if (reduce) return setTip(g.total);
      const eye = window.innerHeight * EYE - el.getBoundingClientRect().top;
      setTip(lengthAtY(g.samples, eye));
    };
    const remeasure = () => {
      g = measure(el, panels.current.filter((p): p is HTMLDivElement => Boolean(p)));
      setGeo(g);
      setStill(reduce);
      update();
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    const ro = new ResizeObserver(() => requestAnimationFrame(remeasure));
    ro.observe(el);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      ro.disconnect();
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", onScroll);
    };
  }, []);

  const tipPoint = geo ? pointAt(geo.samples, tip) : null;
  const rowOn = (i: number) => still || Boolean(geo && tipPoint && tip > 0 && tipPoint.y >= geo.panelTops[i]! + 40);

  return (
    <div ref={root} className="relative mt-[80px]">
      {geo && tipPoint && (
        <svg
          aria-hidden
          className="pointer-events-none absolute left-0 top-0 z-0 hidden md:block"
          width={r2(geo.width)}
          height={r2(geo.height)}
          viewBox={`0 0 ${r2(geo.width)} ${r2(geo.height)}`}
        >
          <defs>
            <linearGradient id={`${id}-trail`} gradientUnits="userSpaceOnUse" x1="0" x2="0" y1={r2(tipPoint.y - 700)} y2={r2(tipPoint.y)}>
              <stop offset="0" stopColor="#fff" stopOpacity="0" />
              <stop offset="0.4" stopColor="#fff" stopOpacity="0.45" />
              <stop offset="0.9" stopColor="#fff" stopOpacity="0.95" />
              <stop offset="1" stopColor="#fff" stopOpacity="0.7" />
            </linearGradient>
            <filter id={`${id}-glow`} x="-50%" y="-50%" width="200%" height="200%">
              <feGaussianBlur stdDeviation="4" />
            </filter>
          </defs>
          <path d={geo.d} fill="none" stroke="#2a2a2a" strokeWidth="1" strokeDasharray="3 5" />
          <path
            d={geo.d}
            fill="none"
            stroke={`url(#${id}-trail)`}
            strokeWidth="3"
            strokeDasharray={`${r2(tip)} ${r2(geo.total + 10)}`}
            filter={`url(#${id}-glow)`}
            opacity="0.6"
          />
          <path d={geo.d} fill="none" stroke={`url(#${id}-trail)`} strokeWidth="1.2" strokeDasharray={`${r2(tip)} ${r2(geo.total + 10)}`} />
          {tip > 0 && tip < geo.total && (
            <g>
              <circle cx={r2(tipPoint.x)} cy={r2(tipPoint.y)} r="12" fill="#fff" opacity="0.14" filter={`url(#${id}-glow)`} />
              <circle cx={r2(tipPoint.x)} cy={r2(tipPoint.y)} r="3" fill="#fff" />
            </g>
          )}
        </svg>
      )}

      <div className="relative space-y-[110px] md:space-y-[150px]">
        {ROWS.map((row, i) => {
          const on = rowOn(i);
          const flip = i % 2 === 1;
          return (
            <div key={row.n} className="grid items-center gap-10 md:grid-cols-2 md:gap-[72px]">
              <div className={flip ? "md:order-2" : ""}>
                <div className={reveal(on)} style={delay(on, 0)}>
                  <Eyebrow n={row.n}>{row.eyebrow}</Eyebrow>
                </div>
                <h3 className={`mt-5 text-[26px] font-medium leading-[32px] tracking-[-0.04em] ${reveal(on)}`} style={delay(on, 1)}>
                  <span className="block text-white">{row.title}</span>
                  <span className="block text-[#a9a9a9]">{row.sub}</span>
                </h3>
                <p className={`mt-5 max-w-[440px] text-[14.5px] leading-[22px] tracking-[-0.01em] text-[#a8a8a8] ${reveal(on)}`} style={delay(on, 2)}>
                  {row.body}
                </p>
              </div>
              <div
                ref={(el) => {
                  panels.current[i] = el;
                }}
                className={`relative flex h-[380px] items-center justify-center border border-[#191919] px-5 ${flip ? "md:order-1" : ""}`}
                style={{ backgroundImage: STAGE_BG, backgroundSize: "100% 100%, 8px 8px" }}
              >
                <div
                  className={`flex w-full justify-center transition-[scale,filter,opacity] duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                    on ? "scale-100 opacity-100 brightness-100" : "scale-[0.97] opacity-70 brightness-[0.6]"
                  }`}
                >
                  <row.Mock />
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
