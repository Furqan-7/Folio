import Link from "next/link";
import { BookGrid, BookRow, EmptyState } from "../../components/books/BookCard";
import { LengthShelf } from "../../components/library/LengthShelf";
import { ReadingRoom } from "../../components/library/ReadingRoom";
import { SpinShelf } from "../../components/library/SpinShelf";
import { SectionHeading } from "../../components/site/ui";
import type { BookCard, Genre, ShelfCard } from "../../lib/library";
import { apiGet, getMe } from "../../lib/server";
import type { Pulse } from "../../lib/habit";
import { HomeHabit } from "../../components/habit/HomeHabit";
import { SearchBox } from "../search/SearchForm";

/** How many books the page shows in full at the bottom; past that, "See all" opens search. */
const ALL_LIMIT = 60;

interface Collection {
  slug: string;
  title: string;
  blurb: string;
  total: number;
  books: BookCard[];
}

export type LibraryDesign = 1 | 2 | 3;

/** The library page. With a design number it opens with that showcase on top. */
export async function LibraryView({ design }: { design?: LibraryDesign }) {
  const me = await getMe();
  const [all, popular, collections, genres, cont, recs, pulse] = await Promise.all([
    apiGet<{ total: number; books: BookCard[] }>(`/books?limit=${ALL_LIMIT}&sort=popular`),
    apiGet<{ books: BookCard[] }>("/books/trending?limit=12"),
    apiGet<{ collections: Collection[] }>("/collections?limit=12"),
    apiGet<{ genres: Genre[] }>("/genres"),
    me ? apiGet<{ books: ShelfCard[] }>("/me/continue") : Promise.resolve({ data: null }),
    me ? apiGet<{ books: BookCard[]; basedOn: string }>("/recommendations?limit=12") : Promise.resolve({ data: null }),
    me ? apiGet<Pulse>("/me/pulse") : Promise.resolve({ data: null }),
  ]);
  const total = all.data?.total ?? 0;
  const progress = new Map(cont.data?.books.map((b) => [b.id, b.progressPercent]));
  const read = popular.data?.books.filter((b) => b.readers > 0) ?? [];
  const genreList = genres.data?.genres.filter((g) => (g.bookCount ?? 0) > 0) ?? [];
  const everything = all.data?.books ?? [];
  const covered = everything.filter((b) => b.coverUrl);
  return (
    <div>
      {design && covered.length >= 6 && (
        <div className="mb-16">
          {design === 1 && <ReadingRoom books={covered.slice(0, 12)} total={total} />}
          {design === 2 && <LengthShelf books={covered} />}
          {design === 3 && <SpinShelf books={covered.slice(0, 16)} />}
        </div>
      )}

      <div className="flex flex-col gap-8 md:flex-row md:items-end md:justify-between">
        <SectionHeading
          as="h1"
          title="The library."
          sub={total ? `${total.toLocaleString("en-IN")} ${total === 1 ? "book" : "books"}, free to read.` : "Opening soon."}
        />
        <div className="w-full md:w-[340px]">
          <SearchBox />
        </div>
      </div>

      {pulse.data && <HomeHabit pulse={pulse.data} />}

      {all.status >= 500 && (
        <div className="mt-12">
          <EmptyState title="The library isn't answering">We couldn't load books just now. Refresh the page in a moment.</EmptyState>
        </div>
      )}
      {all.status < 500 && total === 0 && (
        <div className="mt-12">
          <EmptyState title="No books yet">Every book passes a rights check before it appears here. The first ones are being checked now.</EmptyState>
        </div>
      )}

      {cont.data && cont.data.books.length > 0 && (
        <BookRow title="Continue reading" books={cont.data.books} progress={(b) => progress.get(b.id)} href="/me/books?shelf=reading" />
      )}
      {recs.data && recs.data.books.length > 0 && (
        <BookRow
          title="For you"
          sub={recs.data.basedOn === "genres" ? "Picked from the genres you read." : "Popular with readers while we learn what you like."}
          books={recs.data.books}
        />
      )}
      {read.length > 0 && <BookRow title="What readers are reading" sub="Most readers in the last 30 days." books={read} />}
      {collections.data?.collections.map((c) => (
        <BookRow key={c.slug} title={c.title} sub={c.blurb} books={c.books} href={c.total > c.books.length ? `/collections/${c.slug}` : undefined} />
      ))}

      {genreList.length > 0 && (
        <section className="mt-16">
          <h2 className="text-[19px] font-medium tracking-[-0.035em] text-white">Genres</h2>
          <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {genreList.map((g) => (
              <Link
                key={g.id}
                href={`/genres/${g.slug}`}
                className="flex items-center justify-between rounded-[9px] border border-[#232323] bg-[#141414] px-4 py-3.5 transition-colors hover:border-[#3a3a3a]"
              >
                <span className="truncate text-[13.5px] text-[#e8e8e8]">{g.name}</span>
                <span className="font-mono text-[11px] text-[#666]">{g.bookCount}</span>
              </Link>
            ))}
          </div>
        </section>
      )}

      {everything.length > 0 && (
        <section className="mt-16" aria-labelledby="all-books">
          <div className="flex items-end justify-between gap-4">
            <div>
              <h2 id="all-books" className="text-[19px] font-medium tracking-[-0.035em] text-white">
                All books
              </h2>
              <p className="mt-1 text-[13px] leading-5 text-[#8a8a8a]">Everything on the shelves, most read first.</p>
            </div>
            {total > everything.length && (
              <Link href="/search" className="shrink-0 text-[12.5px] text-[#8a8a8a] hover:text-white">
                See all {total.toLocaleString("en-IN")}
              </Link>
            )}
          </div>
          <div className="mt-6">
            <BookGrid books={everything} />
          </div>
        </section>
      )}
    </div>
  );
}
