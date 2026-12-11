import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BookGrid } from "../../../components/books/BookCard";
import type { BookCard } from "../../../lib/library";
import { apiGet } from "../../../lib/server";

interface Author {
  id: string;
  name: string;
  slug: string;
  bio: string | null;
  birthYear: number | null;
  deathYear: number | null;
}

async function load(slug: string) {
  return apiGet<{ author: Author; books: BookCard[] }>(`/authors/${encodeURIComponent(slug)}`);
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { data } = await load((await params).slug);
  return { title: data?.author.name ?? "Author" };
}

export default async function AuthorPage({ params }: { params: Promise<{ slug: string }> }) {
  const { status, data } = await load((await params).slug);
  if (status === 404) notFound();
  if (!data) throw new Error("Author failed to load");
  const { author, books } = data;
  const life = author.birthYear || author.deathYear ? `${author.birthYear ?? "?"}–${author.deathYear ?? ""}` : null;
  return (
    <div>
      <h1 className="text-[34px] font-medium leading-[40px] tracking-[-0.045em] md:text-[40px] md:leading-[46px]">
        <span className="block text-white">{author.name}</span>
        <span className="block text-[#a9a9a9]">
          {books.length} {books.length === 1 ? "book" : "books"} on Folio
        </span>
      </h1>
      {life && <p className="mt-4 font-mono text-[11px] text-[#666]">{life}</p>}
      {author.bio && <p className="mt-6 max-w-[620px] whitespace-pre-line text-[14.5px] leading-6 text-[#bcbcbc]">{author.bio}</p>}
      <div className="mt-12">
        <BookGrid books={books} />
      </div>
    </div>
  );
}
