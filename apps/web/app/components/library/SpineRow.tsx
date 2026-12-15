import Link from "next/link";
import type { BookCard } from "../../lib/library";
import { CLOTHS, SpineIcon, hash, iconFor } from "./spines";

const SERIF = '"Iowan Old Style", "Palatino Linotype", Palatino, "Book Antiqua", Georgia, serif';

/**
 * Books standing in a row on a black, glossy floor: plain cloth spines in Folio's palette with
 * their titles set in type, and one book turned face-out to show its cover.
 */
export function SpineRow({ featured, books, title, sub }: { featured: BookCard; books: BookCard[]; title: string; sub: string }) {
  const spines = books.slice(0, 14);
  const left = spines.slice(0, 2);
  const right = spines.slice(2);
  return (
    <section aria-labelledby="spine-row" className="mt-6 overflow-hidden rounded-[22px] border border-[#1d1d1d] bg-[radial-gradient(120%_80%_at_50%_0%,#1a1a1a,#050505_60%)] sm:mt-8 sm:rounded-[28px]">
      <div className="flex flex-col gap-2 px-6 pt-7 sm:flex-row sm:items-end sm:justify-between sm:px-10 sm:pt-10">
        <div>
          <p className="font-mono text-[10.5px] uppercase tracking-[0.12em] text-[#6f6f6f]">Spine out</p>
          <h2 id="spine-row" className="mt-2 text-[24px] font-medium tracking-[-0.045em] text-white sm:text-[28px]">
            {title}
          </h2>
        </div>
        <p className="max-w-[320px] text-[13px] leading-5 text-[#8a8a8a]">{sub}</p>
      </div>

      <div className="relative mt-8 px-3 pb-10 sm:mt-12 sm:px-10 sm:pb-16 [--s:0.62] sm:[--s:0.85] lg:[--s:1]">
        {/* The glossy floor the books stand on. */}
        <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-[42%] bg-[radial-gradient(60%_70%_at_50%_0%,rgba(255,255,255,0.07),rgba(255,255,255,0)_70%)]" />
        <div className="relative flex items-end justify-center gap-[3px] [-webkit-box-reflect:below_1px_linear-gradient(transparent_62%,rgba(255,255,255,0.22))] sm:gap-[5px]">
          {left.map((b, i) => (
            <ClothSpine key={b.id} book={b} index={i} />
          ))}
          <FaceOut book={featured} />
          {right.map((b, i) => (
            <ClothSpine key={b.id} book={b} index={i + 2} />
          ))}
        </div>
      </div>
    </section>
  );
}

function ClothSpine({ book, index }: { book: BookCard; index: number }) {
  const h = hash(book.slug);
  const cloth = CLOTHS[h % CLOTHS.length]!;
  const height = 290 + ((h >> 5) % 6) * 11; // 290–345px at full size
  // Phones show the first few; wider screens fill the row.
  const visibility = index >= 10 ? "hidden lg:flex" : index >= 5 ? "hidden sm:flex" : "flex";
  return (
    <Link
      href={`/books/${book.slug}`}
      title={`${book.title} — ${book.author}`}
      className={`${visibility} group relative w-[calc(42px*var(--s))] shrink-0 flex-col items-center justify-between rounded-t-[4px] rounded-b-[2px] py-[calc(14px*var(--s))] transition-transform duration-300 ease-out hover:-translate-y-2.5 focus-visible:-translate-y-2.5`}
      style={{ height: `calc(${height}px * var(--s))`, background: cloth.bg, color: cloth.ink, fontFamily: SERIF }}
    >
      <span aria-hidden className="absolute inset-0 rounded-[inherit] bg-[linear-gradient(90deg,rgba(0,0,0,0.35),rgba(255,255,255,0.14)_18%,rgba(255,255,255,0)_50%,rgba(0,0,0,0.3))]" />
      <span aria-hidden className="relative h-px w-[60%]" style={{ background: cloth.rule }} />
      <span className="relative my-[calc(10px*var(--s))] min-h-0 flex-1 overflow-hidden text-ellipsis whitespace-nowrap text-[length:calc(16px*var(--s))] leading-none tracking-[0.01em] [writing-mode:vertical-rl]">
        {book.title}
      </span>
      <SpineIcon name={iconFor(book.slug)} className="relative mb-[calc(8px*var(--s))] size-[calc(14px*var(--s))]" />
      <span aria-hidden className="relative h-px w-[60%]" style={{ background: cloth.rule }} />
    </Link>
  );
}

function FaceOut({ book }: { book: BookCard }) {
  return (
    <Link
      href={`/books/${book.slug}`}
      className="group relative mx-[calc(4px*var(--s))] w-[calc(220px*var(--s))] shrink-0 transition-transform duration-300 ease-out hover:-translate-y-2.5 focus-visible:-translate-y-2.5"
      title={`${book.title} — ${book.author}`}
    >
      {/* Page edges showing past the cover, on the right. */}
      <span aria-hidden className="absolute inset-y-[3px] -right-[5px] w-[8px] rounded-r-[2px] bg-[repeating-linear-gradient(90deg,#f3efe6_0_1px,#d8d3c8_1px_2px)]" />
      <span className="relative block aspect-[2/3] overflow-hidden rounded-[3px] bg-[#141414] shadow-[0_18px_40px_-12px_rgba(0,0,0,0.9)]">
        {book.coverUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- covers come from our CDN at their own size
          <img src={book.coverUrl} alt={`${book.title} by ${book.author}`} className="absolute inset-0 size-full object-cover" />
        ) : (
          <span className="absolute inset-0 flex items-center justify-center p-4 text-center text-white">{book.title}</span>
        )}
        <span aria-hidden className="absolute inset-y-0 left-0 w-[7%] bg-[linear-gradient(90deg,rgba(0,0,0,0.45),rgba(255,255,255,0.12),rgba(0,0,0,0))]" />
      </span>
    </Link>
  );
}
