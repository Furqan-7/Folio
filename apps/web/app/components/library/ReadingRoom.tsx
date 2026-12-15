"use client";

import Link from "next/link";
import { useState } from "react";
import { duration, type BookCard } from "../../lib/library";
import { hash } from "./spines";

const SERIF = '"Iowan Old Style", "Palatino Linotype", Palatino, "Book Antiqua", Georgia, serif';
const INK = "#241d14";

/**
 * Design 1, "The reading room": a shelf in a quiet room. Books stand, lean and lie stacked between
 * brass bookends; point at any of them and its library card fills in beside the shelf.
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
      aria-labelledby="reading-room"
      className="relative overflow-hidden rounded-[22px] bg-[#ece5d5] [--rs:0.74] sm:rounded-[28px] sm:[--rs:1]"
      style={{ backgroundImage: "repeating-linear-gradient(transparent 0 33px, rgba(90,66,30,0.09) 33px 34px)" }}
    >
      {/* Margin rule, as on a ledger page. */}
      <span aria-hidden className="absolute inset-y-0 left-[22px] w-px bg-[#c9785e]/40 sm:left-[38px]" />

      <div className="relative grid gap-8 px-7 pt-8 sm:px-14 sm:pt-12 md:grid-cols-[1fr_300px] md:gap-12">
        <div>
          <p className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-[#7b6a4f]">
            Folio · Shelf 01 · {total.toLocaleString("en-IN")} volumes
          </p>
          <h2 id="reading-room" className="mt-4 text-[46px] leading-[0.95] tracking-[-0.03em] sm:text-[76px]" style={{ fontFamily: SERIF, color: INK }}>
            Take one
            <br />
            <em className="font-normal">down.</em>
          </h2>
          <p className="mt-5 max-w-[420px] text-[14px] leading-[1.55] text-[#5a4d39]">
            Every book here is in the public domain and free to read. Point at a spine to pull its card, then open it and start.
          </p>
        </div>
        <LibraryCard book={current} number={active + 1} />
      </div>

      {/* The shelf. */}
      <div className="relative mt-10 px-4 sm:mt-14 sm:px-10">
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
        <div className="h-[16px] bg-[linear-gradient(#5a4532,#3a2b1f_45%,#241a12)] shadow-[0_14px_22px_-10px_rgba(40,25,10,0.7)] sm:h-[20px]" />
        <div className="h-[34px] bg-[linear-gradient(rgba(60,40,20,0.16),rgba(60,40,20,0))] sm:h-[48px]" />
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
      className={`${className} relative min-w-0 shrink-0 flex-col items-center overflow-hidden rounded-t-[3px] rounded-b-[1px] shadow-[3px_0_5px_rgba(40,25,10,0.35)] transition-transform duration-300 ease-out ${active ? "-translate-y-4" : "hover:-translate-y-2"}`}
      style={{
        width: `calc(${width}px * var(--rs, 1))`,
        height: `${height}%`,
        backgroundImage: `url(${book.coverUrl})`,
        backgroundSize: "auto 150%",
        backgroundPosition: `${slice}% 0%`,
      }}
    >
      <span aria-hidden className="absolute inset-0 bg-[linear-gradient(90deg,rgba(20,10,0,0.5),rgba(255,240,210,0.16)_16%,rgba(0,0,0,0)_46%,rgba(20,10,0,0.55))]" />
      {/* Paper label, pasted on. */}
      <span
        className="relative mt-[14%] max-h-[58%] overflow-hidden text-ellipsis whitespace-nowrap rounded-[2px] border border-[#a98b55] bg-[#f3ead3] px-[3px] py-2 text-[10.5px] uppercase leading-none tracking-[0.1em] shadow-[0_1px_2px_rgba(0,0,0,0.35)] outline outline-1 outline-offset-[-3px] outline-[#a98b55]/50 [writing-mode:vertical-rl] sm:px-[5px] sm:text-[12px]"
        style={{ fontFamily: SERIF, color: INK }}
      >
        {book.title}
      </span>
      {/* Gilt bands with the author's initials between them. */}
      <span className="relative mt-auto mb-[12%] flex w-full flex-col items-center gap-[5px]">
        <span aria-hidden className="h-[2px] w-full bg-[linear-gradient(90deg,#7a5a24,#e2c27a,#7a5a24)]" />
        <span className="text-[9px] tracking-[0.08em] text-[#e9cf8d] sm:text-[10px]" style={{ fontFamily: SERIF }}>
          {initials(book.author)}
        </span>
        <span aria-hidden className="h-[2px] w-full bg-[linear-gradient(90deg,#7a5a24,#e2c27a,#7a5a24)]" />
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
      className={`relative flex items-center overflow-hidden rounded-[2px] px-3 shadow-[0_2px_4px_rgba(40,25,10,0.35)] transition-transform duration-300 ${active ? "translate-x-3" : "hover:translate-x-1.5"}`}
      style={{
        width: widths[index],
        height: heights[index],
        marginLeft: index === 1 ? 12 : index === 2 ? -8 : 0,
        backgroundImage: `url(${book.coverUrl})`,
        backgroundSize: "140% auto",
        backgroundPosition: "50% 30%",
      }}
    >
      <span aria-hidden className="absolute inset-0 bg-[linear-gradient(rgba(20,10,0,0.45),rgba(255,240,210,0.14)_22%,rgba(0,0,0,0)_55%,rgba(20,10,0,0.5))]" />
      <span
        className="relative mx-auto max-w-[78%] truncate rounded-[2px] border border-[#a98b55] bg-[#f3ead3] px-2 py-[3px] text-[10px] uppercase leading-none tracking-[0.1em]"
        style={{ fontFamily: SERIF, color: INK }}
      >
        {book.title}
      </span>
    </Link>
  );
}

function Bookend({ side }: { side: "left" | "right" }) {
  return (
    <span aria-hidden className={`relative flex h-[46%] w-[26px] shrink-0 flex-col justify-end sm:w-[34px] ${side === "left" ? "mr-1" : "ml-1"}`}>
      <span
        className={`h-full w-full bg-[linear-gradient(90deg,#6e5226,#d1ad66_40%,#8c6a33)] shadow-[2px_2px_6px_rgba(40,25,10,0.4)] ${side === "left" ? "rounded-tl-[14px]" : "rounded-tr-[14px]"}`}
      />
      <span className="absolute bottom-[30%] left-1/2 -translate-x-1/2 text-[13px] text-[#4a3412]/70" style={{ fontFamily: SERIF }}>
        F
      </span>
    </span>
  );
}

function LibraryCard({ book, number }: { book: BookCard; number: number }) {
  return (
    <div className="relative self-start" aria-live="polite">
      <div
        className="relative rotate-[1.2deg] rounded-[4px] border border-[#d9cfb8] bg-[#fbf7ec] p-5 shadow-[0_18px_30px_-18px_rgba(60,40,15,0.55)]"
        style={{ backgroundImage: "repeating-linear-gradient(transparent 0 27px, rgba(110,140,180,0.22) 27px 28px)", backgroundPosition: "0 46px" }}
      >
        <div className="flex items-baseline justify-between font-mono text-[10px] uppercase tracking-[0.14em] text-[#8a7656]">
          <span>Library card</span>
          <span>No. {String(number).padStart(3, "0")}</span>
        </div>
        <dl className="mt-4 text-[13px] leading-[28px]" style={{ color: INK }}>
          <Row label="Title">
            <span className="text-[15px]" style={{ fontFamily: SERIF }}>
              {book.title}
            </span>
          </Row>
          <Row label="Author">{book.author}</Row>
          <Row label="Length">{duration(book.readingMinutes)}</Row>
          <Row label="Readers">{book.readers > 0 ? book.readers.toLocaleString("en-IN") : "Be the first"}</Row>
        </dl>
        <div className="mt-2 flex justify-end">
          <span className="-rotate-[6deg] rounded-[3px] border-2 border-[#a8322b]/75 px-2 py-1 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[#a8322b]/80">
            Free · No due date
          </span>
        </div>
        <Link
          href={`/books/${book.slug}`}
          className="mt-4 flex h-[38px] items-center justify-center rounded-[6px] text-[13px] font-medium text-[#fbf7ec] transition-opacity hover:opacity-90"
          style={{ background: INK }}
        >
          Open the book
        </Link>
      </div>
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[64px_1fr] gap-2">
      <dt className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#8a7656]">{label}</dt>
      <dd className="truncate">{children}</dd>
    </div>
  );
}
