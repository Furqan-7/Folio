import { r2 } from "./dither";

/*
 * An engraved bookplate. The picture is only horizontal lines, thicker where the scene is darker:
 * sky lines thin out toward the horizon, the moon is rings only, hills are mid-weight, and an open
 * book lies in the foreground with light pages and heavy ground around it.
 */
const INK = "#1b1b1a";
const PAPER = "#ecebe6";
const PX = 46;
const PY = 96;
const PW = 308;
const PH = 236;
const SPINE = PW / 2;
const MOON = { x: 214, y: 70, r: 28 };

/** Top edge of the open book's pages at x (picture coords). */
function pageTop(x: number) {
  const t = Math.abs(x - SPINE) / (PW / 2 - 26);
  if (t > 1) return Infinity;
  return 178 - 30 * Math.sin(Math.PI * Math.min(1, t) * 0.85) + 6 * t * t;
}
const pageBottom = (x: number) => 212 + 6 * Math.pow(Math.abs(x - SPINE) / (PW / 2), 2);

function darkness(x: number, y: number) {
  const horizon = 132 + 9 * Math.sin(x / 37) + 6 * Math.sin(x / 13 + 1);
  if (y >= pageTop(x) && y <= pageBottom(x)) return 0.05; // the pages
  if (y > horizon + 32) return 0.92; // ground
  if (y > horizon) return 0.55 + 0.3 * ((y - horizon) / 32); // hills
  if (Math.hypot(x - MOON.x, y - MOON.y) < MOON.r + 6) return 0; // the moon, left white
  return 0.1 + 0.6 * Math.pow(1 - y / horizon, 1.4); // sky
}

function engraving() {
  const rects: { x: number; y: number; w: number; h: number }[] = [];
  const step = 2;
  for (let y = 2; y < PH; y += 4.2) {
    let runStart = 0;
    let runH = -1;
    for (let x = 0; x <= PW; x += step) {
      const d = x < PW ? darkness(x, y) : -1;
      const h = d < 0 ? -1 : Math.round((0.25 + 2.6 * d) * 4) / 4;
      if (h !== runH) {
        if (runH > 0.3) rects.push({ x: runStart, y, w: x - runStart, h: runH });
        runStart = x;
        runH = h;
      }
    }
  }
  return rects;
}

const RECTS = engraving();

export function Bookplate({ className = "", style }: { className?: string; style?: React.CSSProperties }) {
  const pages = (side: -1 | 1) => {
    const pts: string[] = [];
    for (let k = 0; k <= 24; k++) {
      const x = SPINE + side * (k / 24) * (PW / 2 - 26);
      pts.push(`${r2(PX + x)} ${r2(PY + pageTop(x))}`);
    }
    return `M ${pts.join(" L ")}`;
  };
  return (
    <svg viewBox="0 0 400 480" className={`drop-shadow-[0_30px_50px_rgba(0,0,0,0.8)] ${className}`} style={style} aria-hidden>
      <rect x="0" y="0" width="400" height="480" rx="3" fill={PAPER} />
      <rect x="16" y="16" width="368" height="448" fill="none" stroke={INK} strokeWidth="2.2" />
      <rect x="23" y="23" width="354" height="434" fill="none" stroke={INK} strokeWidth="0.8" />
      <text x="200" y="70" textAnchor="middle" fill={INK} fontSize="22" fontWeight="600" letterSpacing="7">
        EX LIBRIS
      </text>
      <g>
        {RECTS.map((r, i) => (
          <rect key={i} x={r2(PX + r.x)} y={r2(PY + r.y - r.h / 2)} width={r2(r.w)} height={r2(r.h)} fill={INK} />
        ))}
      </g>
      {[0, 5, 10, 15].map((d) => (
        <circle key={d} cx={PX + MOON.x} cy={PY + MOON.y} r={MOON.r - d} fill="none" stroke={INK} strokeWidth={d ? 0.6 : 1.1} />
      ))}
      <path d={pages(-1)} fill="none" stroke={INK} strokeWidth="1.6" />
      <path d={pages(1)} fill="none" stroke={INK} strokeWidth="1.6" />
      <line x1={PX + SPINE} x2={PX + SPINE} y1={r2(PY + pageTop(SPINE))} y2={r2(PY + pageBottom(SPINE))} stroke={INK} strokeWidth="1.2" />
      {[0, 1, 2, 3, 4, 5].map((k) => (
        <g key={k}>
          <line x1={PX + 40} x2={PX + SPINE - 16} y1={PY + 188 + k * 3.6} y2={PY + 188 + k * 3.6} stroke={INK} strokeWidth="0.45" opacity="0.7" />
          <line x1={PX + SPINE + 16} x2={PX + PW - 40} y1={PY + 188 + k * 3.6} y2={PY + 188 + k * 3.6} stroke={INK} strokeWidth="0.45" opacity="0.7" />
        </g>
      ))}
      <rect x={PX} y={PY} width={PW} height={PH} fill="none" stroke={INK} strokeWidth="1.2" />
      <text x="200" y="372" textAnchor="middle" fill={INK} fontSize="10" fontWeight="600" letterSpacing="3.2">
        THIS BOOK BELONGS TO
      </text>
      <line x1="90" x2="310" y1="412" y2="412" stroke={INK} strokeWidth="0.9" />
      <text x="200" y="440" textAnchor="middle" fill={INK} fontSize="9" fontWeight="500" letterSpacing="4">
        FOLIO · A PAGE A DAY
      </text>
    </svg>
  );
}

/** A library date stamp. `text-white mix-blend-difference`: dark on the paper, light on the page. */
export function DateStamp({ className = "", style }: { className?: string; style?: React.CSSProperties }) {
  return (
    <svg viewBox="0 0 180 180" className={`text-white mix-blend-difference ${className}`} style={style} aria-hidden>
      <defs>
        <path id="folio-stamp-ring" d="M 90 90 m -60 0 a 60 60 0 1 1 120 0 a 60 60 0 1 1 -120 0" />
      </defs>
      <circle cx="90" cy="90" r="78" fill="none" stroke="currentColor" strokeWidth="2.4" />
      <circle cx="90" cy="90" r="71" fill="none" stroke="currentColor" strokeWidth="0.9" />
      <circle cx="90" cy="90" r="47" fill="none" stroke="currentColor" strokeWidth="0.9" />
      <text fill="currentColor" fontSize="10.5" fontWeight="600" letterSpacing="2.6" fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace">
        <textPath href="#folio-stamp-ring" startOffset="0">
          READ · FOLIO LIBRARY · A PAGE A DAY ·
        </textPath>
      </text>
      <text x="90" y="79" textAnchor="middle" fill="currentColor" fontSize="10" fontWeight="600" letterSpacing="3" fontFamily="ui-monospace, monospace">
        DAY
      </text>
      <text x="90" y="110" textAnchor="middle" fill="currentColor" fontSize="30" fontWeight="700" letterSpacing="1" fontFamily="ui-monospace, monospace">
        001
      </text>
    </svg>
  );
}
