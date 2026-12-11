import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BookGrid, EmptyState, Pagination } from "../../../components/books/BookCard";
import type { BookPage } from "../../../lib/library";
import { apiGet } from "../../../lib/server";

type Data = BookPage & { collection: { slug: string; title: string; blurb: string } };

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const { data } = await apiGet<Data>(`/collections/${encodeURIComponent(slug)}?limit=1`);
  return { title: data?.collection.title ?? "Collection" };
}

export default async function CollectionPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ page?: string }> }) {
  const { slug } = await params;
  const page = Math.max(1, Number((await searchParams).page) || 1);
  const { status, data } = await apiGet<Data>(`/collections/${encodeURIComponent(slug)}?page=${page}&limit=24`);
  if (status === 404) notFound();
  if (!data) throw new Error("Collection failed to load");
  return (
    <div>
      <h1 className="text-[34px] font-medium leading-[40px] tracking-[-0.045em]">
        <span className="block text-white">{data.collection.title}.</span>
        <span className="block text-[#a9a9a9]">{data.collection.blurb}</span>
      </h1>
      <p className="mt-4 font-mono text-[11px] text-[#666]">
        {data.total.toLocaleString("en-IN")} {data.total === 1 ? "book" : "books"} · updates itself as books join the library
      </p>
      <div className="mt-10">
        {data.total === 0 ? (
          <EmptyState title="Nothing here yet">No book in the library fits this collection yet.</EmptyState>
        ) : (
          <>
            <BookGrid books={data.books} />
            <Pagination page={page} pageSize={data.pageSize} total={data.total} href={(n) => `/collections/${slug}?page=${n}`} />
          </>
        )}
      </div>
    </div>
  );
}
