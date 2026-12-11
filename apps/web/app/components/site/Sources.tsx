/** Where the books come from. Names only: small abstract marks, never the sources' own logos. */
const SOURCES: { name: string; icon: React.ReactNode; nudge?: string }[] = [
  {
    name: "Standard Ebooks",
    icon: (
      <svg width="30" height="30" viewBox="0 0 30 30" fill="none" aria-hidden>
        {[7, 12, 17, 22].map((y, i) => (
          <rect key={y} x={5 + i} y={y} width={20 - i * 2} height="2" rx="1" fill="#6b6b6b" />
        ))}
      </svg>
    ),
  },
  {
    name: "Project Gutenberg",
    icon: (
      <svg width="30" height="30" viewBox="0 0 30 30" fill="none" aria-hidden>
        <rect x="6.5" y="5.5" width="17" height="19" rx="1.5" stroke="#6b6b6b" />
        {[0, 1, 2, 3, 4].map((i) => (
          <rect key={i} x="10" y={9.5 + i * 3} width={i === 4 ? 6 : 10} height="1.4" fill="#6b6b6b" />
        ))}
      </svg>
    ),
    nudge: "translate-y-[1px]",
  },
  {
    name: "Wikisource",
    icon: (
      <svg width="30" height="30" viewBox="0 0 30 30" fill="none" aria-hidden>
        {[0, 1, 2, 3, 4].map((i) =>
          [0, 1, 2, 3, 4].map((j) => (
            <circle key={`${i}${j}`} cx={7 + i * 4} cy={7 + j * 4} r={(i + j) % 2 ? 0.9 : 1.6} fill="#6b6b6b" />
          )),
        )}
      </svg>
    ),
  },
  {
    name: "Creative Commons",
    icon: (
      <svg width="30" height="30" viewBox="0 0 30 30" fill="none" aria-hidden>
        <circle cx="15" cy="15" r="9.5" stroke="#6b6b6b" />
        <circle cx="15" cy="15" r="5" stroke="#6b6b6b" />
        <circle cx="15" cy="15" r="1.4" fill="#6b6b6b" />
      </svg>
    ),
    nudge: "-translate-x-[1px]",
  },
];

export function Sources() {
  return (
    <section aria-label="Where the books come from" className="relative z-10 mx-auto max-w-[1144px] px-6 lg:px-0">
      <p className="text-center text-[14.5px] tracking-[-0.01em]">
        <span className="text-white">Every book comes from a source we can name.</span>{" "}
        <span className="text-[#a9a9a9]">Public domain or openly licensed, nothing else.</span>
      </p>
      <div className="mt-[40px] grid grid-cols-2 border-y border-[#191919] md:grid-cols-4">
        {SOURCES.map((s, i) => (
          <div
            key={s.name}
            className={`flex h-[162px] flex-col items-center justify-center gap-4 border-[#191919] ${i % 2 ? "border-l" : ""} ${
              i >= 2 ? "border-t md:border-t-0" : ""
            } ${i === 2 ? "md:border-l" : ""}`}
          >
            <span className={s.nudge}>{s.icon}</span>
            <span className="text-[14px] font-medium tracking-[-0.01em] text-[#a8a8a8]">{s.name}</span>
          </div>
        ))}
      </div>
    </section>
  );
}
