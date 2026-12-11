import type { Metadata } from "next";
import { Suspense } from "react";
import { BookGrid, EmptyState, Pagination } from "../../components/books/BookCard";
import type { BookPage, Genre } from "../../lib/library";
import { apiGet } from "../../lib/server";
import { LENGTHS, queryString, SORTS, type Search } from "./params";
import { FilterSelect, SearchBox } from "./SearchForm";

export const metadata: Metadata = { title: "Search" };

export default async function SearchPage({ searchParams }: { searchParams: Promise<Search> }) {
  const q = await searchParams;
  const page = Math.max(1, Number(q.page) || 1);
  const [found, genres] = await Promise.all([
    apiGet<BookPage>(`/books?${queryString({ q: q.q, genre: q.genre, length: q.length, sort: q.sort }, { page: String(page), limit: "24" })}`),
    apiGet<{ genres: Genre[] }>("/genres"),
  ]);
  const genreOptions = [{ value: "", label: "All genres" }, ...(genres.data?.genres ?? []).filter((g) => g.bookCount).map((g) => ({ value: g.slug, label: g.name }))];
  const filtered = Boolean(q.q || q.genre || q.length);

  return (
    <div>
      <h1 className="text-[34px] font-medium leading-[40px] tracking-[-0.045em]">
        <span className="block text-white">Search.</span>
        <span className="block text-[#a9a9a9]">{q.q ? `Results for “${q.q}”` : "Every book in the library."}</span>
      </h1>
      <Suspense>
        <div className="mt-8 max-w-[560px]">
          <SearchBox autoFocus={!q.q} />
        </div>
        <div className="mt-5 grid max-w-[560px] grid-cols-3 gap-3">
          <FilterSelect name="genre" label="Genre" options={genreOptions} />
          <FilterSelect name="length" label="Length" options={LENGTHS} />
          <FilterSelect name="sort" label="Sort" options={SORTS} />
        </div>
      </Suspense>

      <div className="mt-10">
        {found.status >= 500 || !found.data ? (
          <EmptyState title="Search isn't answering">Try again in a moment.</EmptyState>
        ) : found.data.total === 0 ? (
          <EmptyState title={filtered ? "Nothing matches" : "No books yet"}>
            {filtered ? "Try fewer words, or clear a filter. Search looks in titles, authors, translators and subjects." : "The first books are going through their rights check."}
          </EmptyState>
        ) : (
          <>
            <p className="mb-6 font-mono text-[11px] text-[#666]">
              {found.data.total.toLocaleString("en-IN")} {found.data.total === 1 ? "book" : "books"}
            </p>
            <BookGrid books={found.data.books} />
            <Pagination page={page} pageSize={found.data.pageSize} total={found.data.total} href={(n) => `/search?${queryString(q, { page: String(n) })}`} />
          </>
        )}
      </div>
    </div>
  );
}
