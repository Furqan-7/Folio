"use client";

import Link from "next/link";
import { useState } from "react";
import { duration, type BookCard } from "../../lib/library";
import { SectionHeading, btn } from "../site/ui";
import { hash } from "./spines";

/**
 * Design 1, "The reading room": a dark shelf between steel bookends. Books stand, lean and lie
 * stacked; their spines are shown in greys until you point at one, which lights up in its own
 * colours while its library card fills in beside the shelf.
 */
export function ReadingRoom({ books, total }: { books: BookCard[]; total: number }) {
  const [active, setActive] = useState(0);
  const standing = books.slice(0, 7);
  const leaning = books[7];
  const stack = books.slice(8, 11);
  const last = books.slice(11, 12);
  const current = books[active] ?? books[0]!;
  const pick = (b: BookCard) => () => setActive(books.indexOf(b));

  return (
    <section
      aria-label="The reading room"
      className="relative overflow-hidden rounded-[14px] border border-[#1d1d1d] bg-[#0f0f0f] [--rs:0.74] sm:[--rs:1]"
      style={{ backgroundImage: "radial-gradient(rgba(255,255,255,0.06) 1px, transparent 1px)", backgroundSize: "7px 7px" }}
    >
      <div className="relative grid gap-8 px-6 pt-8 sm:px-10 sm:pt-11 md:grid-cols-[1fr_300px] md:gap-12">
        <div>
          <p className="mb-5 font-mono text-[10.5px] uppercase tracking-[0.12em] text-[#666]">
            Shelf 01 · {total.toLocaleString("en-IN")} volumes
          </p>
          <SectionHeading title="Take one down." sub="Every book here is free." lead="Point at a spine to pull its library card, then open the book and start reading." />
        </div>
        <LibraryCard book={current} number={active + 1} />
      </div>

      {/* The shelf. */}
      <div className="relative mt-10 px-4 sm:mt-12 sm:px-10">
        <div className="flex h-[260px] items-end justify-center sm:h-[340px]">
          <Bookend side="left" />
          <div className="flex h-full items-end gap-[3px] px-1 sm:gap-[4px]">
            {standing.map((b, i) => (
              <Standing key={b.id} book={b} active={books.indexOf(b) === active} onPick={pick(b)} className={i >= 4 ? "hidden sm:flex" : "flex"} />
            ))}
          </div>
          {leaning && (
            <div className="flex h-full origin-bottom-left -rotate-[7deg] items-end pl-[20px] sm:pl-[26px]">
              <Standing book={leaning} active={books.indexOf(leaning) === active} onPick={pick(leaning)} className="flex" />
            </div>
          )}
          {stack.length === 3 && (
            <div className="ml-6 hidden flex-col items-center gap-[2px] self-end sm:flex">
              {stack.map((b, i) => (
                <Lying key={b.id} book={b} index={i} active={books.indexOf(b) === active} onPick={pick(b)} />
              ))}
            </div>
          )}
          {last.map((b) => (
            <div key={b.id} className="ml-3 hidden h-full items-end lg:flex">
              <Standing book={b} active={books.indexOf(b) === active} onPick={pick(b)} className="flex" />
            </div>
          ))}
          <Bookend side="right" />
        </div>
      </div>
      <div className="relative">
        <div className="h-[14px] border-t border-[#3a3a3a] bg-[linear-gradient(#262626,#141414)] shadow-[0_18px_30px_-10px_rgba(0,0,0,0.9)] sm:h-[18px]" />
        <div className="h-[34px] bg-[linear-gradient(rgba(255,255,255,0.025),rgba(255,255,255,0))] sm:h-[48px]" />
      </div>
    </section>
  );
}

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter((w) => /^[A-Z]/.test(w))
    .map((w) => w[0])
    .slice(0, 3)
    .join(".");
}

/** Covers show in greys on the shelf; the book you point at shows its own colours. */
const tone = (on: boolean) => (on ? "grayscale-0 brightness-100" : "grayscale brightness-[0.78] hover:grayscale-0 hover:brightness-100");

function Standing({ book, active, onPick, className }: { book: BookCard; active: boolean; onPick: () => void; className: string }) {
  const h = hash(book.slug);
  const width = 52 + (h % 5) * 8; // 52–84px
  const height = 80 + ((h >> 4) % 5) * 5; // 80–100% of the shelf
  const slice = 10 + ((h >> 8) % 80);
  return (
    <Link
      href={`/books/${book.slug}`}
      onMouseEnter={onPick}
      onFocus={onPick}
      aria-label={`${book.title} by ${book.author}`}
      className={`${className} ${tone(active)} relative min-w-0 shrink-0 flex-col items-center overflow-hidden rounded-t-[3px] rounded-b-[1px] border border-[#2b2b2b] shadow-[3px_0_6px_rgba(0,0,0,0.6)] transition-[transform,filter] duration-300 ease-out ${active ? "-translate-y-4" : "hover:-translate-y-2"}`}
      style={{
        width: `calc(${width}px * var(--rs, 1))`,
        height: `${height}%`,
        backgroundImage: `url(${book.coverUrl})`,
        backgroundSize: "auto 150%",
        backgroundPosition: `${slice}% 0%`,
      }}
    >
      <span aria-hidden className="absolute inset-0 bg-[linear-gradient(90deg,rgba(0,0,0,0.55),rgba(255,255,255,0.1)_16%,rgba(0,0,0,0)_46%,rgba(0,0,0,0.6))]" />
      {/* Title label. */}
      <span className="relative mt-[14%] max-h-[58%] overflow-hidden text-ellipsis whitespace-nowrap rounded-[3px] border border-[#3a3a3a] bg-[#0f0f0f]/90 px-[4px] py-2 text-[10.5px] font-medium uppercase leading-none tracking-[0.08em] text-[#e8e8e8] [writing-mode:vertical-rl] sm:px-[6px] sm:text-[11.5px]">
        {book.title}
      </span>
      {/* Two hairline bands with the author's initials between them. */}
      <span className="relative mt-auto mb-[12%] flex w-full flex-col items-center gap-[5px]">
        <span aria-hidden className="h-px w-full bg-[#8a8a8a]/70" />
        <span className="font-mono text-[9px] tracking-[0.04em] text-[#e8e8e8] sm:text-[10px]">{initials(book.author)}</span>
        <span aria-hidden className="h-px w-full bg-[#8a8a8a]/70" />
      </span>
    </Link>
  );
}

function Lying({ book, index, active, onPick }: { book: BookCard; index: number; active: boolean; onPick: () => void }) {
  const widths = [190, 214, 202];
  const heights = [30, 38, 34];
  return (
    <Link
      href={`/books/${book.slug}`}
      onMouseEnter={onPick}
      onFocus={onPick}
      aria-label={`${book.title} by ${book.author}`}
      className={`${tone(active)} relative flex items-center overflow-hidden rounded-[2px] border border-[#2b2b2b] px-3 shadow-[0_3px_6px_rgba(0,0,0,0.6)] transition-[transform,filter] duration-300 ${active ? "translate-x-3" : "hover:translate-x-1.5"}`}
      style={{
        width: widths[index],
        height: heights[index],
        marginLeft: index === 1 ? 12 : index === 2 ? -8 : 0,
        backgroundImage: `url(${book.coverUrl})`,
        backgroundSize: "140% auto",
        backgroundPosition: "50% 30%",
      }}
    >
      <span aria-hidden className="absolute inset-0 bg-[linear-gradient(rgba(0,0,0,0.5),rgba(255,255,255,0.08)_22%,rgba(0,0,0,0)_55%,rgba(0,0,0,0.55))]" />
      <span className="relative mx-auto max-w-[78%] truncate rounded-[3px] border border-[#3a3a3a] bg-[#0f0f0f]/90 px-2 py-[3px] text-[10px] font-medium uppercase leading-none tracking-[0.08em] text-[#e8e8e8]">
        {book.title}
      </span>
    </Link>
  );
}

function Bookend({ side }: { side: "left" | "right" }) {
  return (
    <span aria-hidden className={`relative flex h-[46%] w-[26px] shrink-0 flex-col justify-end sm:w-[34px] ${side === "left" ? "mr-1" : "ml-1"}`}>
      <span
        className={`h-full w-full border border-[#444] bg-[linear-gradient(90deg,#1d1d1d,#4a4a4d_45%,#262626)] shadow-[inset_0_1px_0_rgba(255,255,255,0.12),2px_2px_8px_rgba(0,0,0,0.7)] ${side === "left" ? "rounded-tl-[14px]" : "rounded-tr-[14px]"}`}
      />
      <span className="absolute bottom-[30%] left-1/2 -translate-x-1/2 font-mono text-[11px] text-[#8a8a8a]">F</span>
    </span>
  );
}

function LibraryCard({ book, number }: { book: BookCard; number: number }) {
  return (
    <div className="relative self-start" aria-live="polite">
      <div className="rounded-[10px] border border-[#232323] bg-[#141414] p-5 shadow-[0_20px_60px_-20px_rgba(0,0,0,0.8)]">
        <div className="flex items-baseline justify-between font-mono text-[10.5px] uppercase tracking-[0.12em] text-[#666]">
          <span>Library card</span>
          <span>No. {String(number).padStart(3, "0")}</span>
        </div>
        <dl className="mt-4 border-t border-[#191919] text-[13px]">
          <Row label="Title">
            <span className="font-medium text-white">{book.title}</span>
          </Row>
          <Row label="Author">{book.author}</Row>
          <Row label="Length">{duration(book.readingMinutes)}</Row>
          <Row label="Readers">{book.readers > 0 ? book.readers.toLocaleString("en-IN") : "Be the first"}</Row>
        </dl>
        <div className="mt-3 flex justify-end">
          <span className="-rotate-[5deg] rounded-[4px] border border-dashed border-[#444] px-2 py-1 font-mono text-[10px] uppercase tracking-[0.12em] text-[#8a8a8a]">
            Free · No due date
          </span>
        </div>
        <Link href={`/books/${book.slug}`} className={`${btn.primary} mt-4 w-full`}>
          Open the book
        </Link>
      </div>
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[70px_1fr] items-center gap-2 border-b border-[#191919] py-2.5">
      <dt className="font-mono text-[10.5px] uppercase tracking-[0.1em] text-[#666]">{label}</dt>
      <dd className="truncate text-[#bcbcbc]">{children}</dd>
    </div>
  );
}
