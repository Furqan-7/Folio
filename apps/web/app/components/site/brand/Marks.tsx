/**
 * The Folio mark: an F set on a 5×5 dot screen, the dots growing toward the bottom, in the same
 * dot language as the page's dithered objects. Holds up at 16px.
 */
const F = ["11111", "10000", "11110", "10000", "10000"];

export function Mark({ size = 26, className = "" }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" className={className} aria-hidden>
      <rect x="0.5" y="0.5" width="63" height="63" rx="15" fill="#161616" stroke="#2c2c2c" />
      {F.flatMap((row, j) =>
        [...row].map((bit, i) => (
          <circle
            key={`${i}-${j}`}
            cx={14 + i * 9}
            cy={14 + j * 9}
            r={bit === "1" ? 2.6 + j * 0.45 : 1.1}
            fill={bit === "1" ? "#ededed" : "#3a3a3a"}
          />
        )),
      )}
    </svg>
  );
}

export function Wordmark({ className = "" }: { className?: string }) {
  return <span className={`text-[22px] font-[450] tracking-[-0.03em] text-white ${className}`}>folio</span>;
}
