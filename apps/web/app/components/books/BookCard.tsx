import Link from "next/link";
import { duration, type BookCard as Card } from "../../lib/library";
import { Cover } from "./Cover";

export function Stars({ value, className = "" }: { value: number; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-[2px] ${className}`} aria-label={`${value} out of 5`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <svg key={i} width="10" height="10" viewBox="0 0 10 10" aria-hidden>
          <path
            d="M5 .8l1.25 2.6 2.85.38-2.08 1.97.52 2.83L5 7.22 2.46 8.58l.52-2.83L.9 3.78l2.85-.38z"
            fill={value >= i - 0.25 ? "#e8e8e8" : value >= i - 0.75 ? "#8a8a8a" : "none"}
            stroke={value >= i - 0.75 ? "none" : "#444"}
            strokeWidth=".8"
          />
        </svg>
      ))}
    </span>
  );
}

/** A book on a grid or a shelf row: cover, title, author, length. Real numbers only. */
export function BookCard({ book, progress, className = "" }: { book: Card; progress?: number; className?: string }) {
  return (
    <Link href={`/books/${book.slug}`} className={`group block min-w-0 ${className}`}>
      <Cover title={book.title} author={book.author} coverUrl={book.coverUrl} className="transition-transform duration-300 group-hover:-translate-y-1" />
      {progress !== undefined && (
        <div className="mt-2.5 h-[3px] overflow-hidden rounded-full bg-[#232323]" aria-label={`${Math.round(progress)}% read`}>
          <div className="h-full rounded-full bg-[#e8e8e8]" style={{ width: `${Math.min(100, Math.max(2, progress))}%` }} />
        </div>
      )}
      <p className="mt-3 truncate text-[13.5px] font-medium tracking-[-0.01em] text-white">{book.title}</p>
      <p className="mt-0.5 truncate text-[12.5px] text-[#8a8a8a]">{book.author}</p>
      <p className="mt-1.5 flex items-center gap-2 font-mono text-[10.5px] text-[#666]">
        <span>{progress !== undefined ? `${Math.round(progress)}% read` : duration(book.readingMinutes)}</span>
        {book.rating !== null && book.ratingCount > 0 && (
          <>
            <span className="text-[#3a3a3a]">·</span>
            <Stars value={book.rating} />
          </>
        )}
      </p>
    </Link>
  );
}

export function BookGrid({ books, progress }: { books: Card[]; progress?: (b: Card) => number | undefined }) {
  return (
    <div className="grid grid-cols-2 gap-x-5 gap-y-9 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
      {books.map((b) => (
        <BookCard key={b.id} book={b} progress={progress?.(b)} />
      ))}
    </div>
  );
}

/** A titled row that scrolls sideways on small screens. */
export function BookRow({
  title,
  sub,
  href,
  books,
  progress,
}: {
  title: string;
  sub?: string;
  href?: string;
  books: Card[];
  progress?: (b: Card) => number | undefined;
}) {
  return (
    <section className="mt-14">
      <div className="flex items-end justify-between gap-4">
        <div className="min-w-0">
          <h2 className="text-[19px] font-medium tracking-[-0.035em] text-white">{title}</h2>
          {sub && <p className="mt-1 text-[13px] leading-5 text-[#8a8a8a]">{sub}</p>}
        </div>
        {href && (
          <Link href={href} className="shrink-0 text-[12.5px] text-[#8a8a8a] hover:text-white">
            See all
          </Link>
        )}
      </div>
      <div className="-mx-6 mt-6 flex gap-5 overflow-x-auto px-6 pb-2 [scrollbar-width:none] lg:mx-0 lg:grid lg:grid-cols-6 lg:overflow-visible lg:px-0">
        {books.map((b) => (
          <BookCard key={b.id} book={b} progress={progress?.(b)} className="w-[132px] shrink-0 lg:w-auto" />
        ))}
      </div>
    </section>
  );
}

export function EmptyState({ title, children, action }: { title: string; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="rounded-[10px] border border-dashed border-[#2a2a2a] px-6 py-12 text-center">
      <p className="text-[15px] font-medium tracking-[-0.01em] text-white">{title}</p>
      <p className="mx-auto mt-2 max-w-[420px] text-[13px] leading-5 text-[#8a8a8a]">{children}</p>
      {action && <div className="mt-5 flex justify-center">{action}</div>}
    </div>
  );
}

export function Pagination({ page, pageSize, total, href }: { page: number; pageSize: number; total: number; href: (page: number) => string }) {
  const last = Math.max(1, Math.ceil(total / pageSize));
  if (last <= 1) return null;
  const link = "flex h-[32px] min-w-[32px] items-center justify-center rounded-[7px] border px-2.5 text-[12px]";
  return (
    <nav aria-label="Pages" className="mt-12 flex items-center justify-center gap-2">
      {page > 1 && (
        <Link href={href(page - 1)} className={`${link} border-[#2b2b2b] text-[#cfcfcf] hover:bg-[#1d1d1d]`}>
          Previous
        </Link>
      )}
      <span className="px-3 font-mono text-[11px] text-[#666]">
        Page {page} of {last}
      </span>
      {page < last && (
        <Link href={href(page + 1)} className={`${link} border-[#2b2b2b] text-[#cfcfcf] hover:bg-[#1d1d1d]`}>
          Next
        </Link>
      )}
    </nav>
  );
}
