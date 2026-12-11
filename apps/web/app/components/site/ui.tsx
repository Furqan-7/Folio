import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";

/** Button classes, exactly as the design file gives them. Every button is 36px tall, 7px radius. */
export const btn = {
  primary:
    "flex h-[36px] items-center justify-center rounded-[7px] border border-white/70 bg-[linear-gradient(180deg,#ffffff_0%,#f1f1f1_40%,#d2d2d2_100%)] px-[16px] text-[11.5px] font-semibold tracking-[-0.01em] text-[#161616] shadow-[0_2px_10px_rgba(0,0,0,0.55),inset_0_-1px_0_rgba(0,0,0,0.12)] transition-[filter] hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:brightness-100",
  secondary:
    "flex h-[36px] items-center justify-center rounded-[7px] border border-[#2b2b2b] bg-[#1d1d1d] px-[14px] text-[11.5px] font-semibold tracking-[-0.01em] text-[#ededed] shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] transition-colors hover:bg-[#252525] disabled:cursor-not-allowed disabled:opacity-60",
  silver:
    "flex h-[36px] items-center justify-center rounded-[7px] border border-[#5b5b5f] bg-[linear-gradient(180deg,#78787c_0%,#5a5a5e_45%,#434346_100%)] px-[15px] text-[11.5px] font-semibold tracking-[-0.01em] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.22),0_1px_2px_rgba(0,0,0,0.6)] transition-[filter] hover:brightness-110",
  text: "text-[13px] font-medium tracking-[-0.01em] text-[#e8e8e8] hover:text-white",
  footer: "text-[13px] text-[#8a8a8a] transition-colors hover:text-white",
};

export const card = "rounded-[10px] border border-[#232323] bg-[#141414] shadow-[0_20px_60px_-20px_rgba(0,0,0,0.8)]";
export const container = "mx-auto max-w-[1144px] px-6 lg:px-0";

/** Reveal: rise 16px, sharpen from a 3px blur, fade in. Stagger with delay(n). */
export const reveal = (on: boolean) =>
  `transition-[opacity,translate,filter] duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] ${
    on ? "translate-y-0 opacity-100 blur-0" : "translate-y-4 opacity-0 blur-[3px]"
  }`;
export const delay = (on: boolean, n: number) => ({ transitionDelay: on ? `${n * 110}ms` : "0ms" });

export function SectionHeading({
  title,
  sub,
  lead,
  center = false,
  as: Tag = "h2",
}: {
  title: string;
  sub: string;
  lead?: ReactNode;
  center?: boolean;
  as?: "h1" | "h2";
}) {
  return (
    <div className={center ? "text-center" : ""}>
      <Tag className="text-[34px] font-medium leading-[40px] tracking-[-0.045em]">
        <span className="block text-white">{title}</span>
        <span className="block text-[#a9a9a9]">{sub}</span>
      </Tag>
      {lead && (
        <p className={`mt-[24px] max-w-[520px] text-[14.5px] leading-5 tracking-[-0.01em] text-[#bcbcbc] ${center ? "mx-auto" : ""}`}>
          {lead}
        </p>
      )}
    </div>
  );
}

export function Check() {
  return (
    <span className="flex size-[18px] shrink-0 items-center justify-center rounded-full border border-[#333] text-[#e8e8e8]">
      <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden>
        <path d="M2.5 6.2 5 8.5l4.5-5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </span>
  );
}

export function Pill({ children, state = "idle" }: { children: ReactNode; state?: "idle" | "active" | "off" }) {
  const look =
    state === "active"
      ? "border-[#e8e8e8] text-white"
      : state === "off"
        ? "border-dashed border-[#3a3a3a] text-[#5f5f5f]"
        : "border-[#333] text-[#9a9a9a]";
  return <span className={`rounded-full border px-2 py-[2px] text-[10.5px] ${look}`}>{children}</span>;
}

export function Caption({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <p className={`font-mono text-[11px] text-[#666] ${className}`}>{children}</p>;
}

export function Eyebrow({ n, children }: { n: string; children: ReactNode }) {
  return (
    <p className="flex items-center gap-3 text-[12px] font-medium tracking-[-0.01em] text-[#7a7a7a]">
      <span className="font-mono text-[11px] text-[#555]">{n}</span>
      {children}
    </p>
  );
}

/** Hairline cell grid: stacked rules on mobile, column rules on desktop. */
export function CellGrid({ cells, cols = 3 }: { cells: ReactNode[]; cols?: 2 | 3 | 4 }) {
  const grid = cols === 4 ? "md:grid-cols-4" : cols === 2 ? "md:grid-cols-2" : "md:grid-cols-3";
  return (
    <div className={`grid border-y border-[#191919] ${grid}`}>
      {cells.map((cell, i) => (
        <div key={i} className={`border-[#191919] ${i ? "border-t md:border-l md:border-t-0" : ""}`}>
          {cell}
        </div>
      ))}
    </div>
  );
}

export function ButtonLink({ variant, className = "", ...props }: ComponentProps<typeof Link> & { variant: keyof typeof btn }) {
  return <Link {...props} className={`${btn[variant]} ${className}`} />;
}
