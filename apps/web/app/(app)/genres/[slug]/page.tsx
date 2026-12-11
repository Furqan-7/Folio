import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BookGrid, EmptyState, Pagination } from "../../../components/books/BookCard";
import type { BookPage, Genre } from "../../../lib/library";
import { apiGet } from "../../../lib/server";
import { LENGTHS, queryString, SORTS, type Search } from "../../search/params";
import { FilterSelect } from "../../search/SearchForm";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const { data } = await apiGet<{ genre: Genre }>(`/genres/${encodeURIComponent(slug)}?limit=1`);
  return { title: data?.genre.name ?? "Genre" };
}

export default async function GenrePage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<Search> }) {
  const { slug } = await params;
  const q = await searchParams;
  const page = Math.max(1, Number(q.page) || 1);
  const { status, data } = await apiGet<BookPage & { genre: Genre }>(
    `/genres/${encodeURIComponent(slug)}?${queryString({ length: q.length, sort: q.sort }, { page: String(page), limit: "24" })}`,
  );
  if (status === 404) notFound();
  if (!data) throw new Error("Genre failed to load");
  return (
    <div>
      <h1 className="text-[34px] font-medium leading-[40px] tracking-[-0.045em]">
        <span className="block text-white">{data.genre.name}.</span>
        <span className="block text-[#a9a9a9]">
          {data.total.toLocaleString("en-IN")} {data.total === 1 ? "book" : "books"}
        </span>
      </h1>
      <Suspense>
        <div className="mt-8 grid max-w-[372px] grid-cols-2 gap-3">
          <FilterSelect name="length" label="Length" options={LENGTHS} />
          <FilterSelect name="sort" label="Sort" options={SORTS} />
        </div>
      </Suspense>
      <div className="mt-10">
        {data.total === 0 ? (
          <EmptyState title="No books here yet">Nothing in this genre has passed its rights check yet.</EmptyState>
        ) : (
          <>
            <BookGrid books={data.books} />
            <Pagination page={page} pageSize={data.pageSize} total={data.total} href={(n) => `/genres/${slug}?${queryString(q, { page: String(n) })}`} />
          </>
        )}
      </div>
    </div>
  );
}
