import { SectionHeading } from "./ui";
import { r2 } from "./objects/dither";

/** Four features, each with a hairline outline shape (1px #d4d4d4, non-scaling strokes). */
const stroke = { stroke: "#d4d4d4", strokeWidth: 1, vectorEffect: "non-scaling-stroke" as const, fill: "none" };

const SHAPES = {
  // An open book: two pages meeting at the spine.
  read: (
    <svg width="64" height="56" viewBox="0 0 64 56" aria-hidden>
      <path d="M32 12 C24 6 12 6 4 9 V48 C12 45 24 45 32 51 Z" {...stroke} />
      <path d="M32 12 C40 6 52 6 60 9 V48 C52 45 40 45 32 51 Z" {...stroke} />
    </svg>
  ),
  // Sound: a source and three arcs.
  listen: (
    <svg width="64" height="56" viewBox="0 0 64 56" aria-hidden>
      <circle cx="20" cy="28" r="3" {...stroke} />
      {[10, 18, 26].map((r) => (
        <path key={r} d={`M${20 + r * 0.5} ${r2(28 - r * 0.866)} A${r} ${r} 0 0 1 ${20 + r * 0.5} ${r2(28 + r * 0.866)}`} {...stroke} />
      ))}
    </svg>
  ),
  // Condensed: a long book narrowing to a few lines.
  summaries: (
    <svg width="64" height="56" viewBox="0 0 64 56" aria-hidden>
      <path d="M6 6 H58 L38 30 V50 H26 V30 Z" {...stroke} />
    </svg>
  ),
  // A week of days.
  streaks: (
    <svg width="64" height="56" viewBox="0 0 64 56" aria-hidden>
      {[0, 1, 2, 3].flatMap((i) => [0, 1, 2].map((j) => <rect key={`${i}${j}`} x={6 + i * 14} y={7 + j * 15} width="10" height="10" rx="1.5" {...stroke} />))}
    </svg>
  ),
};

export const FEATURES: { key: keyof typeof SHAPES; title: string; body: [string, string] }[] = [
  { key: "read", title: "Read", body: ["A clean reader with your font, size and theme.", "It remembers your place on every device."] },
  { key: "listen", title: "Listen", body: ["A natural voice reads any book aloud,", "with the sentence lit up as it goes."] },
  { key: "summaries", title: "Summaries", body: ["Every book in one minute, fifteen minutes,", "or chapter by chapter."] },
  { key: "streaks", title: "Streaks", body: ["A dot for every day you read or listen.", "Watch the year fill in."] },
];

const PANEL_BG = [
  ...[0, 25, 50, 75, 100].map(
    (x) => `radial-gradient(70px 125px at ${x}% 100%, rgba(255,255,255,0.075), rgba(255,255,255,0) 100%)`,
  ),
  "linear-gradient(180deg, rgba(255,255,255,0) 0%, rgba(255,255,255,0.008) 45%, rgba(255,255,255,0.045) 72%, rgba(255,255,255,0.155) 100%)",
].join(",");

export function Features() {
  return (
    <section id="features" className="mx-auto mt-[189px] max-w-[1144px] scroll-mt-[80px] px-6 lg:px-0">
      <SectionHeading
        title="Four ways into a book."
        sub="One place to keep going."
        lead="Read it, listen to it, get the gist of it, and come back tomorrow. Your place carries across all four."
      />
      <div className="mt-[80px] hidden h-[230px] grid-cols-4 border-y border-[#191919] md:grid" style={{ backgroundImage: PANEL_BG }}>
        {FEATURES.map((f, i) => (
          <div key={f.key} className={`relative border-[#191919] ${i ? "border-l" : ""}`}>
            <div className="absolute left-1/2 top-[87px] -translate-x-1/2 -translate-y-1/2">{SHAPES[f.key]}</div>
          </div>
        ))}
      </div>
      <div className="mt-[64px] grid grid-cols-1 gap-12 sm:grid-cols-2 md:mt-[28px] md:grid-cols-4 md:gap-0">
        {FEATURES.map((f) => (
          <div key={f.key} className="md:pr-6">
            <div className="mb-6 md:hidden">{SHAPES[f.key]}</div>
            <h3 className="text-[15.5px] font-medium leading-5 tracking-[-0.01em] text-white">{f.title}</h3>
            <p className="mt-2 text-[13px] leading-5 text-[#a8a8a8]">
              {f.body[0]}
              <br className="hidden lg:block" /> {f.body[1]}
            </p>
          </div>
        ))}
      </div>
    </section>
  );
}
