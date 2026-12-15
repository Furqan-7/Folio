import Link from "next/link";
import type { BookCard } from "../../lib/library";
import { hash } from "./spines";

const SERIF = '"Iowan Old Style", "Palatino Linotype", Palatino, "Book Antiqua", Georgia, serif';

/**
 * The library's front shelf: real covers turned spine-out on a black shelf, on a light dotted card.
 * Each spine is a slice of the book's own cover art with its title set down the middle.
 */
export function OnMyShelf({ books, total }: { books: BookCard[]; total: number }) {
  const shelf = books.filter((b) => b.coverUrl).slice(0, 10);
  if (shelf.length < 4) return null;
  return (
    <section
      aria-labelledby="on-my-shelf"
      className="relative overflow-hidden rounded-[22px] bg-[#f1f1f0] px-4 pt-8 sm:rounded-[28px] sm:px-8 sm:pt-12"
      style={{ backgroundImage: "radial-gradient(rgba(0,0,0,0.16) 1.1px, transparent 1.2px)", backgroundSize: "22px 22px" }}
    >
      <div className="flex h-[300px] items-end justify-center gap-[3px] sm:h-[360px] sm:gap-[5px] lg:h-[420px]">
        {shelf.map((b, i) => (
          <ArtSpine key={b.id} book={b} className={i >= 8 ? "hidden lg:flex" : i >= 6 ? "hidden sm:flex" : "flex"} />
        ))}
      </div>
      {/* The shelf board, then its shadow falling away under it. */}
      <div className="relative -mx-4 sm:-mx-8">
        <div className="h-[14px] bg-[linear-gradient(#2a2a2a,#111_40%,#0a0a0a)] shadow-[0_10px_18px_-6px_rgba(0,0,0,0.55)] sm:h-[22px]" />
        <div aria-hidden className="pointer-events-none absolute inset-x-[6%] top-full h-[120px] bg-[linear-gradient(rgba(0,0,0,0.12),rgba(0,0,0,0))] [clip-path:polygon(0_0,100%_0,94%_100%,6%_100%)]" />
      </div>
      <div className="relative grid gap-5 pb-8 pt-6 sm:pb-10 sm:pt-8 md:grid-cols-[1fr_330px] md:items-end">
        <div>
          <p className="text-[14px] tracking-[-0.01em] text-[#4a4a4a] sm:text-[16px]">Go on! Judge a book by its cover.</p>
          <h2 id="on-my-shelf" className="mt-1 text-[44px] font-semibold leading-[0.95] tracking-[-0.06em] text-[#1c1c1c] sm:text-[72px]">
            On my shelf …
          </h2>
        </div>
        <p className="text-[14px] leading-[1.45] tracking-[-0.005em] text-[#2b2b2b] sm:text-[15px]">
          Browse a hand-picked shelf of {total > shelf.length ? `${total.toLocaleString("en-IN")} ` : ""}public-domain classics, discover something new,
          and open any spine to start reading. Every book is free.
        </p>
      </div>
    </section>
  );
}

function ArtSpine({ book, className = "" }: { book: BookCard; className?: string }) {
  const h = hash(book.slug);
  const width = 68 + (h % 5) * 10; // 68–108px
  const height = 90 + ((h >> 4) % 4) * 3; // 90–99% of the shelf
  const slice = 15 + ((h >> 8) % 70); // which strip of the cover art shows
  const surname = book.author.split(" ").at(-1) ?? book.author;
  const long = book.title.length > 24;
  return (
    <Link
      href={`/books/${book.slug}`}
      title={`${book.title} — ${book.author}`}
      className={`group relative min-w-0 shrink flex-col items-center justify-between overflow-hidden rounded-t-[5px] rounded-b-[2px] py-3 shadow-[2px_0_6px_rgba(0,0,0,0.25)] transition-transform duration-300 ease-out hover:-translate-y-3 focus-visible:-translate-y-3 sm:py-5 ${className}`}
      style={{
        flex: `0 1 ${width}px`,
        height: `${height}%`,
        backgroundImage: `url(${book.coverUrl})`,
        // Taller than the spine and pinned to the top, so the cover's own title panel stays out of view.
        backgroundSize: "auto 140%",
        backgroundPosition: `${slice}% 0%`,
        fontFamily: SERIF,
      }}
    >
      {/* Curve of the spine: light catching the left edge, falling off to the right. */}
      <span
        aria-hidden
        className="absolute inset-0 bg-[linear-gradient(90deg,rgba(0,0,0,0.45),rgba(255,255,255,0.18)_14%,rgba(0,0,0,0.05)_45%,rgba(0,0,0,0.5))]"
      />
      <span aria-hidden className="absolute inset-x-0 top-[6%] h-px bg-white/40" />
      <span aria-hidden className="absolute inset-x-0 bottom-[6%] h-px bg-white/40" />
      <span className={`relative mt-3 max-h-[70%] overflow-hidden text-ellipsis whitespace-nowrap rounded-[3px] bg-black/55 px-[3px] py-2.5 uppercase leading-none tracking-[0.12em] text-[#f5efe2] backdrop-blur-[2px] [writing-mode:vertical-rl] sm:px-1 ${long ? "text-[10px] sm:text-[12px] lg:text-[13px]" : "text-[11px] sm:text-[14px] lg:text-[15px]"}`}>
        {book.title}
      </span>
      <span className="relative mb-2 max-h-[22%] overflow-hidden text-ellipsis whitespace-nowrap rounded-[3px] bg-black/45 px-[2px] py-1.5 text-[9px] uppercase tracking-[0.16em] text-white/90 [writing-mode:vertical-rl] sm:text-[10px]">
        {surname}
      </span>
    </Link>
  );
}
