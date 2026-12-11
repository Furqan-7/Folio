import { Check, Pill, card } from "../ui";

/** Stage behind the mocks: a faint 8px dot grid with light rising from the bottom. */
export const STAGE_BG = [
  "radial-gradient(60% 55% at 50% 100%, rgba(255,255,255,0.07), rgba(255,255,255,0) 100%)",
  "radial-gradient(rgba(255,255,255,0.07) 1px, transparent 1px)",
].join(",");

/*
 * The mocks show real public domain text (Pride and Prejudice, 1813). Summary and assistant text is
 * written for this page in our own words, as every summary on Folio must be.
 */

export function ReaderMock() {
  return (
    <div className={`${card} w-[min(100%,380px)] overflow-hidden`}>
      <div className="flex items-center justify-between border-b border-[#1f1f1f] px-4 py-3">
        <span className="text-[11.5px] font-medium tracking-[-0.01em] text-[#ededed]">Pride and Prejudice</span>
        <div className="flex gap-1.5">
          <Pill>Light</Pill>
          <Pill>Sepia</Pill>
          <Pill state="active">Dark</Pill>
        </div>
      </div>
      <div className="px-6 pb-5 pt-5">
        <p className="font-mono text-[10.5px] text-[#666]">Chapter 1</p>
        <p className="mt-3 text-[13px] leading-[21px] text-[#8a8a8a]">
          <span className="rounded-[3px] bg-white/[0.09] text-white shadow-[0_0_0_3px_rgba(255,255,255,0.09)]">
            It is a truth universally acknowledged, that a single man in possession of a good fortune, must be in want of a wife.
          </span>{" "}
          However little known the feelings or views of such a man may be on his first entering a neighbourhood, this truth is so
          well fixed in the minds of the surrounding families…
        </p>
      </div>
      <div className="border-t border-[#1f1f1f] px-4 py-3">
        <div className="h-[2px] rounded-full bg-[#262626]">
          <div className="h-full w-[4%] rounded-full bg-[#e8e8e8]" />
        </div>
        <div className="mt-2 flex justify-between font-mono text-[10.5px] text-[#666]">
          <span>Chapter 1 of 61</span>
          <span>Aa · 17px</span>
        </div>
      </div>
    </div>
  );
}

export function ListenMock() {
  const bars = [6, 10, 7, 14, 9, 12, 16, 11, 8, 13, 15, 10, 6, 9, 12, 14, 8, 11, 7, 10, 13, 9, 6, 8];
  return (
    <div className={`${card} w-[min(100%,360px)] p-5`}>
      <div className="flex items-center gap-3">
        <div className="flex h-[52px] w-[38px] items-end rounded-[3px] border border-[#2a2a2a] bg-[#1a1a1a] p-1">
          <div className="h-[2px] w-full bg-[#444]" />
        </div>
        <div>
          <p className="text-[13px] font-medium tracking-[-0.01em] text-white">Chapter 3</p>
          <p className="text-[12px] text-[#8a8a8a]">Pride and Prejudice · Jane Austen</p>
        </div>
      </div>
      <div className="mt-5 flex h-[18px] items-center gap-[3px]" aria-hidden>
        {bars.map((h, i) => (
          <span key={i} className={`w-[3px] rounded-full ${i < 9 ? "bg-[#e8e8e8]" : "bg-[#2e2e2e]"}`} style={{ height: h }} />
        ))}
      </div>
      <div className="mt-2 flex justify-between font-mono text-[10.5px] text-[#666]">
        <span>04:12</span>
        <span>−11:48</span>
      </div>
      <div className="mt-4 flex items-center justify-between">
        <span className="font-mono text-[11px] text-[#9a9a9a]">−15</span>
        <span className="flex size-[40px] items-center justify-center rounded-full bg-[#ededed]">
          <svg width="12" height="14" viewBox="0 0 12 14" aria-hidden>
            <rect x="1" y="1" width="3" height="12" rx="1" fill="#141414" />
            <rect x="8" y="1" width="3" height="12" rx="1" fill="#141414" />
          </svg>
        </span>
        <span className="font-mono text-[11px] text-[#9a9a9a]">+15</span>
      </div>
      <div className="mt-4 flex flex-wrap gap-1.5 border-t border-[#1f1f1f] pt-4">
        <Pill state="active">1.25×</Pill>
        <Pill>Sleep in 20 min</Pill>
        <Pill>Voice: British English</Pill>
      </div>
    </div>
  );
}

export function SummaryMock() {
  return (
    <div className={`${card} w-[min(100%,380px)] p-5`}>
      <div className="flex gap-1.5">
        <Pill state="active">1-minute</Pill>
        <Pill>15-minute</Pill>
        <Pill>Chapter by chapter</Pill>
      </div>
      <p className="mt-4 text-[13px] leading-[21px] text-[#a8a8a8]">
        Elizabeth Bennet meets the wealthy Mr. Darcy and decides he is proud and unkind. He decides her family is beneath him. Both
        are wrong, and the book is the slow, funny work of finding that out.
      </p>
      <p className="mt-4 font-mono text-[10.5px] text-[#666]">Key ideas</p>
      <ul className="mt-2 space-y-2">
        {["First impressions can be badly wrong.", "Pride and prejudice belong to both of them.", "Marriage, money and choice in 1810s England."].map(
          (t) => (
            <li key={t} className="flex items-center gap-2.5 text-[12.5px] text-[#d6d6d6]">
              <Check />
              {t}
            </li>
          ),
        )}
      </ul>
    </div>
  );
}

export function AskMock() {
  return (
    <div className={`${card} w-[min(100%,380px)] p-4`}>
      <div className="ml-auto w-fit max-w-[80%] rounded-[10px] rounded-br-[3px] border border-[#2b2b2b] bg-[#1d1d1d] px-3 py-2 text-[12.5px] text-[#ededed]">
        Who is Mr. Wickham, and why does Darcy dislike him?
      </div>
      <div className="mt-3 max-w-[92%] text-[12.5px] leading-[20px] text-[#a8a8a8]">
        Wickham is an officer who grew up on Darcy’s family estate. So far he has told Elizabeth that Darcy cheated him out of a
        living. You haven’t reached Darcy’s side of the story yet.
      </div>
      <div className="mt-4 flex items-center gap-2 border-t border-[#1f1f1f] pt-3">
        <span className="size-[6px] rounded-full bg-[#e8e8e8] shadow-[0_0_12px_4px_rgba(255,255,255,0.25)]" />
        <span className="font-mono text-[10.5px] text-[#666]">Answers use chapters 1–16 only. No spoilers.</span>
      </div>
    </div>
  );
}

export const ROWS = [
  {
    n: "01",
    eyebrow: "Reader",
    title: "A quiet page.",
    sub: "Your place, on every device.",
    body: "Pick your font, size, spacing and theme: light, sepia or dark. Highlight a line, leave a note, long-press an old word for a plain-English meaning. Close the book on your phone and open it on the web at the same sentence.",
    Mock: ReaderMock,
  },
  {
    n: "02",
    eyebrow: "Listen",
    title: "Any book, read aloud.",
    sub: "Pick up where the page left off.",
    body: "A natural AI voice reads chapter by chapter while the sentence it is reading lights up. Change speed from 0.75× to 2×, set a sleep timer, skip 15 seconds, and switch back to reading without losing your place.",
    Mock: ListenMock,
  },
  {
    n: "03",
    eyebrow: "Summaries",
    title: "The book in a minute.",
    sub: "Or fifteen, or chapter by chapter.",
    body: "Every summary is written in fresh words and checked by an editor before it goes live. Come back after a break and a short recap reminds you what happened so far.",
    Mock: SummaryMock,
  },
  {
    n: "04",
    eyebrow: "Ask the book",
    title: "Ask about what you read.",
    sub: "Never about what comes next.",
    body: "Ask who someone is, what a passage means, or why a character did something. Answers come from the book itself and only from the chapters you have already read.",
    Mock: AskMock,
  },
] as const;
