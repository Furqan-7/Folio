import type { Metadata } from "next";
import Link from "next/link";
import { BookGrid, EmptyState } from "../../../components/books/BookCard";
import { DeviceDownloads } from "../../../components/offline/DeviceDownloads";
import { ButtonLink } from "../../../components/site/ui";
import { SHELF_LABEL, type Shelf, type ShelfCard } from "../../../lib/library";
import { apiGet, requireMe } from "../../../lib/server";

export const metadata: Metadata = { title: "My books", robots: { index: false } };

const TABS: Shelf[] = ["reading", "want", "finished", "abandoned"];
const EMPTY: Record<Shelf, string> = {
  reading: "Open any book and it lands here, with your place kept.",
  want: "Books you mean to read. Add one from any book page.",
  finished: "Books you've read to the end.",
  abandoned: "Books you put down. No judgement: life is short and the library is long.",
};

export default async function MyBooksPage({ searchParams }: { searchParams: Promise<{ shelf?: string }> }) {
  const q = await searchParams;
  const shelf: Shelf = TABS.includes(q.shelf as Shelf) ? (q.shelf as Shelf) : "reading";
  await requireMe(`/me/books?shelf=${shelf}`);
  const { data } = await apiGet<{ books: ShelfCard[]; counts: Record<Shelf, number> }>(`/me/books?shelf=${shelf}`);
  const books = data?.books ?? [];
  return (
    <div>
      <h1 className="text-[34px] font-medium leading-[40px] tracking-[-0.045em]">
        <span className="block text-white">My books.</span>
        <span className="block text-[#a9a9a9]">Four shelves, kept in sync on every device.</span>
      </h1>
      <div className="mt-9">
        <DeviceDownloads />
      </div>
      <nav aria-label="Shelves" className=" flex gap-1 overflow-x-auto border-b border-[#191919]">
        {TABS.map((t) => (
          <Link
            key={t}
            href={`/me/books?shelf=${t}`}
            aria-current={t === shelf ? "page" : undefined}
            className={`-mb-px flex shrink-0 items-center gap-2 border-b px-3 pb-3 text-[13px] ${t === shelf ? "border-white text-white" : "border-transparent text-[#8a8a8a] hover:text-white"}`}
          >
            {SHELF_LABEL[t]}
            <span className="font-mono text-[10.5px] text-[#555]">{data?.counts[t] ?? 0}</span>
          </Link>
        ))}
      </nav>
      <div className="mt-10">
        {books.length === 0 ? (
          <EmptyState title={`Nothing on “${SHELF_LABEL[shelf]}”`} action={<ButtonLink href="/library" variant="secondary">Browse the library</ButtonLink>}>
            {EMPTY[shelf]}
          </EmptyState>
        ) : (
          <BookGrid books={books} progress={shelf === "reading" ? (b) => (b as ShelfCard).progressPercent : undefined} />
        )}
      </div>
    </div>
  );
}
