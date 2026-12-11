"use client";
import { useId, useRef, useState } from "react";
import { r2 } from "./dither";

/**
 * The giant dotted wordmark. Three layers: a #262626 outline; a dot fill under a mask that rises
 * with `p`; brighter dots under a radial mask that follows the pointer.
 */
export function Wordmark({ word, p }: { word: string; p: number }) {
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const ref = useRef<SVGSVGElement>(null);
  const [pointer, setPointer] = useState<{ x: number; y: number } | null>(null);
  const W = 1144;
  const H = 300;
  const text = (props: React.SVGProps<SVGTextElement>) => (
    <text x="0" y="262" textLength={W} lengthAdjust="spacing" fontSize="336" fontWeight="600" letterSpacing="-10" {...props}>
      {word}
    </text>
  );

  return (
    <svg
      ref={ref}
      viewBox={`0 0 ${W} ${H}`}
      className="block h-auto w-full"
      role="img"
      aria-label={word}
      onPointerMove={(e) => {
        const b = ref.current?.getBoundingClientRect();
        if (b) setPointer({ x: ((e.clientX - b.left) / b.width) * W, y: ((e.clientY - b.top) / b.height) * H });
      }}
      onPointerLeave={() => setPointer(null)}
    >
      <defs>
        <pattern id={`${id}-dots`} width="7" height="7" patternUnits="userSpaceOnUse">
          <circle cx="3.5" cy="3.5" r="1.35" fill="#bdbdbd" />
        </pattern>
        <pattern id={`${id}-lit`} width="7" height="7" patternUnits="userSpaceOnUse">
          <circle cx="3.5" cy="3.5" r="1.9" fill="#ffffff" />
        </pattern>
        <linearGradient id={`${id}-rise`} x1="0" x2="0" y1="1" y2="0">
          <stop offset={r2(Math.max(0, p - 0.08))} stopColor="#fff" />
          <stop offset={r2(Math.min(1, p + 0.08))} stopColor="#000" />
        </linearGradient>
        <mask id={`${id}-rise-mask`}>
          <rect width={W} height={H} fill={`url(#${id}-rise)`} />
        </mask>
        <radialGradient id={`${id}-spot`} gradientUnits="userSpaceOnUse" cx={r2(pointer?.x ?? -999)} cy={r2(pointer?.y ?? -999)} r="150">
          <stop offset="0" stopColor="#fff" />
          <stop offset="1" stopColor="#000" />
        </radialGradient>
        <mask id={`${id}-spot-mask`}>
          <rect width={W} height={H} fill={`url(#${id}-spot)`} />
        </mask>
      </defs>
      {text({ fill: "none", stroke: "#262626", strokeWidth: 1 })}
      <g mask={`url(#${id}-rise-mask)`}>{text({ fill: `url(#${id}-dots)` })}</g>
      {pointer && <g mask={`url(#${id}-spot-mask)`}>{text({ fill: `url(#${id}-lit)` })}</g>}
    </svg>
  );
}
