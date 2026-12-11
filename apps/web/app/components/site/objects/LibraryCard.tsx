import { clamp01 } from "./dither";

export interface CardRow {
  label: string;
  value: string;
  dim?: boolean;
}

/**
 * A library card that slides up out of its pocket as `p` goes 0 → 1. Paper (light) for the
 * featured plan, dark card stock otherwise. Ruled lines, typewriter text, a punched hole.
 */
export function LibraryCard({ no, title, rows, light = false, p }: { no: string; title: string; rows: CardRow[]; light?: boolean; p: number }) {
  const e = 1 - Math.pow(1 - clamp01(p), 2);
  const ink = light ? "text-[#141414]" : "text-[#e8e8e8]";
  const faint = light ? "text-[#6f6e69]" : "text-[#666]";
  const rule = light ? "border-[#141414]/20" : "border-[#262626]";
  const empty = Math.max(0, 9 - rows.length);

  return (
    <div aria-hidden className="relative">
      {/* The pocket's mouth. */}
      <div className="relative z-10 mx-[-6px] h-[12px] rounded-[3px] border border-[#1d1d1d] bg-[#070707] shadow-[inset_0_2px_4px_rgba(0,0,0,0.9)]" />
      <div className="-mt-[6px] overflow-hidden pt-[6px]">
        <div
          className={`relative rounded-b-[6px] font-mono ${
            light ? "bg-[#efeee9]" : "border-x border-b border-[#232323] bg-[#141414]"
          } px-5 pb-6 pt-5 shadow-[0_20px_60px_-20px_rgba(0,0,0,0.8)]`}
          style={{ transform: `translateY(${-(1 - e) * 100}%)` }}
        >
          <div className={`flex justify-between text-[10.5px] tracking-[0.18em] ${faint}`}>
            <span>FOLIO</span>
            <span>No. {no}</span>
          </div>
          <div className={`mt-2 border-t-[3px] border-double ${rule}`} />
          <p className={`mt-3 text-[15px] font-semibold uppercase tracking-[0.12em] ${ink}`}>{title}</p>
          <div className={`mt-3 grid grid-cols-[1fr_auto] border-t ${rule} text-[10px] tracking-[0.14em] ${faint}`}>
            <span className={`border-r ${rule} py-1.5`}>ITEM</span>
            <span className="py-1.5 pl-3">ALLOWANCE</span>
          </div>
          {rows.map((r) => (
            <div key={r.label} className={`grid grid-cols-[1fr_auto] border-t ${rule} text-[12px]`}>
              <span className={`border-r ${rule} py-[7px] ${ink}`}>{r.label}</span>
              <span className={`min-w-[104px] py-[7px] pl-3 ${r.dim ? faint : ink}`}>{r.value}</span>
            </div>
          ))}
          {Array.from({ length: empty }, (_, i) => (
            <div key={i} className={`grid h-[32px] grid-cols-[1fr_auto] border-t ${rule}`}>
              <span className={`border-r ${rule}`} />
              <span className="min-w-[104px]" />
            </div>
          ))}
          <div className={`border-t ${rule}`} />
          <div className={`mx-auto mt-5 size-[14px] rounded-full ${light ? "bg-[#0f0f0f]" : "border border-[#262626] bg-[#0b0b0b]"}`} />
        </div>
      </div>
    </div>
  );
}
