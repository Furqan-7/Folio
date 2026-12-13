import Link from "next/link";
import { notFound } from "next/navigation";
import { apiGet } from "../../../lib/server";
import type { BookDetail, Genre } from "../../types";
import { BookEditor } from "./BookEditor";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { data } = await apiGet<BookDetail>(`/admin/books/${(await params).id}`);
  return { title: data?.book.title ?? "Book" };
}

export default async function AdminBook({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [book, genres] = await Promise.all([apiGet<BookDetail>(`/admin/books/${id}`), apiGet<{ genres: Genre[] }>("/genres")]);
  if (book.status === 404 || book.status === 400) notFound();
  if (!book.data) return <p className="text-[13.5px] text-[#8a8a8a]">The API didn&apos;t answer. Is it running?</p>;
  return (
    <>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <Link href="/admin/books" className="text-[12.5px] text-[#8a8a8a] hover:text-white">
          ← All books
        </Link>
        <Link href={`/admin/books/${id}/chapters`} className="font-mono text-[11.5px] text-[#8a8a8a] hover:text-white">
          {book.data.book.source === "pdf" ? "Check the PDF conversion →" : "Chapters →"}
        </Link>
      </div>
      <BookEditor initial={book.data} genres={genres.data?.genres ?? []} />
    </>
  );
}
