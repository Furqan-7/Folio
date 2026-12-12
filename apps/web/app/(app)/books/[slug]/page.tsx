import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BookRow, Stars } from "../../../components/books/BookCard";
import { Cover } from "../../../components/books/Cover";
import { ShelfControl } from "../../../components/books/ShelfControl";
import { DownloadButton } from "../../../components/offline/DownloadButton";
import { btn } from "../../../components/site/ui";
import { duration, pages, SOURCE_NAME, WORDS_PER_MINUTE, type BookCard, type BookDetail, type PublicReview } from "../../../lib/library";
import { apiGet, getMe } from "../../../lib/server";
import { ReviewForm } from "./ReviewForm";

async function load(slug: string) {
  return apiGet<BookDetail>(`/books/${encodeURIComponent(slug)}`);
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { data } = await load((await params).slug);
  if (!data) return { title: "Book" };
  return { title: `${data.book.title} by ${data.book.author.name}`, description: data.book.description?.slice(0, 160) };
}

const years = (a: { birthYear: number | null; deathYear: number | null }) =>
  a.birthYear || a.deathYear ? `${a.birthYear ?? "?"}–${a.deathYear ?? ""}` : null;

export default async function BookPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { status, data } = await load(slug);
  if (status === 404) notFound();
  if (!data) throw new Error("Book failed to load");
  const { book, chapters, me } = data;
  const [reviews, byAuthor, user] = await Promise.all([
    apiGet<{ reviews: PublicReview[] }>(`/books/${encodeURIComponent(slug)}/reviews?limit=20`),
    apiGet<{ books: BookCard[] }>(`/authors/${encodeURIComponent(book.author.slug)}`),
    me ? getMe() : Promise.resolve(null),
  ]);
  const others = byAuthor.data?.books.filter((b) => b.id !== book.id) ?? [];
  const shelf = me?.shelf ?? null;
  const started = shelf && (shelf.progressPercent > 0 || shelf.lastChapter);
  const readHref = `/read/${book.slug}`;
  const listenHref = `/read/${book.slug}?listen=1`;
  const meta = [
    duration(book.readingMinutes),
    `${pages(book.wordCount).toLocaleString("en-IN")} pages`,
    `${chapters.length} ${chapters.length === 1 ? "chapter" : "chapters"}`,
    book.publicationYear ? `first published ${book.publicationYear}` : null,
  ].filter(Boolean);

  return (
    <div>
      <div className="grid gap-10 md:grid-cols-[260px_minmax(0,1fr)] md:gap-14">
        <div className="mx-auto w-[200px] md:w-full">
          <Cover title={book.title} author={book.author.name} coverUrl={book.coverUrl} size="lg" />
        </div>
        <div className="min-w-0">
          <h1 className="text-[34px] font-medium leading-[40px] tracking-[-0.045em] md:text-[40px] md:leading-[46px]">
            <span className="block text-white">{book.title}</span>
            <Link href={`/authors/${book.author.slug}`} className="block text-[#a9a9a9] hover:text-white">
              {book.author.name}
            </Link>
          </h1>
          {book.subtitle && <p className="mt-3 text-[14.5px] text-[#bcbcbc]">{book.subtitle}</p>}
          {book.translatorName && <p className="mt-2 text-[13px] text-[#8a8a8a]">Translated by {book.translatorName}</p>}
          <p className="mt-5 font-mono text-[11px] leading-5 text-[#666]">{meta.join(" · ")}</p>
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-[12.5px] text-[#8a8a8a]">
            {book.ratingCount > 0 && book.rating !== null ? (
              <span className="flex items-center gap-2">
                <Stars value={book.rating} />
                {book.rating.toFixed(1)} from {book.ratingCount} {book.ratingCount === 1 ? "rating" : "ratings"}
              </span>
            ) : (
              <span>No ratings yet</span>
            )}
            {book.readers > 0 && (
              <span>
                {book.readers.toLocaleString("en-IN")} {book.readers === 1 ? "reader" : "readers"}
              </span>
            )}
          </div>

          <div className="mt-7 flex flex-wrap items-center gap-3">
            <Link href={me ? readHref : `/signin?next=${encodeURIComponent(readHref)}`} className={btn.primary}>
              {started ? `Continue reading · ${Math.round(shelf!.progressPercent)}%` : "Start reading"}
            </Link>
            <Link href={me ? listenHref : `/signin?next=${encodeURIComponent(listenHref)}`} className={btn.secondary}>
              <svg width="14" height="14" viewBox="0 0 18 18" fill="none" aria-hidden className="mr-1.5 inline-block align-[-2px]">
                <path d="M3 11V9a6 6 0 0 1 12 0v2" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                <rect x="2.5" y="10.5" width="3.5" height="5" rx="1.2" stroke="currentColor" strokeWidth="1.4" />
                <rect x="12" y="10.5" width="3.5" height="5" rx="1.2" stroke="currentColor" strokeWidth="1.4" />
              </svg>
              Listen
            </Link>
            <ShelfControl bookId={book.id} slug={book.slug} shelf={shelf?.shelf ?? null} signedIn={!!me} />
            {user && <DownloadButton slug={book.slug} plan={user.plan} />}
          </div>
          <p className="mt-3 text-[12px] text-[#666]">
            {book.narratedVoices.length > 0
              ? `Narrated by an AI voice${book.narratedVoices.length > 1 ? ` (${book.narratedVoices.length} to choose from)` : ""}, with the text highlighted as it's read.`
              : "Listen with your device's voice, with the text highlighted as it's read."}
            {!me && " Reading is free. You need an account so Folio can keep your place."}{" "}
            <Link href={`/clubs?book=${book.slug}`} className="underline decoration-[#444] underline-offset-[3px] hover:text-white">
              Read it with friends in a book club.
            </Link>
          </p>

          {book.description && <p className="mt-9 max-w-[620px] text-[14.5px] leading-6 tracking-[-0.01em] text-[#bcbcbc]">{book.description}</p>}
          {book.summaryPreview && (
            <div className="mt-8 max-w-[620px] rounded-[10px] border border-[#232323] bg-[#141414] p-5">
              <p className="font-mono text-[10.5px] text-[#666]">Summary · written by Folio, reviewed before publishing</p>
              <p className="mt-2 text-[13.5px] leading-6 text-[#d0d0d0]">{book.summaryPreview}</p>
              <Link href={`/books/${book.slug}/summary`} className="mt-4 inline-block text-[12.5px] font-medium text-white underline decoration-[#444] underline-offset-[3px] hover:decoration-[#999]">
                Summaries and key takeaways
              </Link>
            </div>
          )}
          {book.genres.length > 0 && (
            <div className="mt-7 flex flex-wrap gap-2">
              {book.genres.map((g) => (
                <Link key={g.id} href={`/genres/${g.slug}`} className="rounded-full border border-[#2e2e2e] px-3 py-1 text-[12px] text-[#bcbcbc] hover:border-[#4a4a4a] hover:text-white">
                  {g.name}
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="mt-16 grid gap-14 lg:grid-cols-[minmax(0,1fr)_360px]">
        <section>
          <h2 className="text-[19px] font-medium tracking-[-0.035em] text-white">Contents</h2>
          <ol className="mt-5 border-t border-[#191919]">
            {chapters.map((c) => (
              <li key={c.id} className="border-b border-[#191919]">
                <Link
                  href={me ? `${readHref}?ch=${c.number}` : `/signin?next=${encodeURIComponent(`${readHref}?ch=${c.number}`)}`}
                  className="group flex items-center justify-between gap-4 py-3"
                >
                  <span className="flex min-w-0 items-baseline gap-4">
                    <span className="w-7 shrink-0 font-mono text-[11px] text-[#555]">{String(c.number).padStart(2, "0")}</span>
                    <span className="truncate text-[13.5px] text-[#d6d6d6] group-hover:text-white">{c.title}</span>
                  </span>
                  <span className="shrink-0 font-mono text-[10.5px] text-[#555]">{duration(c.wordCount / WORDS_PER_MINUTE)}</span>
                </Link>
              </li>
            ))}
          </ol>
        </section>

        <aside className="space-y-10">
          <section>
            <h2 className="text-[15.5px] font-medium tracking-[-0.01em] text-white">This edition</h2>
            <dl className="mt-4 space-y-3 text-[13px]">
              <div>
                <dt className="font-mono text-[10.5px] text-[#666]">Source</dt>
                <dd className="mt-0.5 text-[#d0d0d0]">
                  {book.sourceUrl ? (
                    <a href={book.sourceUrl} target="_blank" rel="noreferrer" className="underline decoration-[#444] underline-offset-[3px] hover:text-white">
                      {SOURCE_NAME[book.source]}
                    </a>
                  ) : (
                    SOURCE_NAME[book.source]
                  )}
                </dd>
              </div>
              <div>
                <dt className="font-mono text-[10.5px] text-[#666]">License</dt>
                <dd className="mt-0.5 text-[#d0d0d0]">
                  {book.licenseUrl ? (
                    <a href={book.licenseUrl} target="_blank" rel="noreferrer" className="underline decoration-[#444] underline-offset-[3px] hover:text-white">
                      {book.license === "CC0-1.0" ? "CC0 1.0 (public domain dedication)" : book.license}
                    </a>
                  ) : book.license === "public-domain" ? (
                    "Public domain"
                  ) : book.license === "author-grant" ? (
                    "Shared by the author"
                  ) : (
                    book.license
                  )}
                </dd>
              </div>
              {book.addedBy && (
                <div>
                  <dt className="font-mono text-[10.5px] text-[#666]">Added by</dt>
                  <dd className="mt-0.5 text-[#d0d0d0]">
                    {book.addedBy.username ? (
                      <Link href={`/u/${book.addedBy.username}`} className="underline decoration-[#444] underline-offset-[3px] hover:text-white">
                        {book.addedBy.name}
                      </Link>
                    ) : (
                      book.addedBy.name
                    )}
                  </dd>
                </div>
              )}
              <div>
                <dt className="font-mono text-[10.5px] text-[#666]">Author</dt>
                <dd className="mt-0.5 text-[#d0d0d0]">
                  {book.author.name}
                  {years(book.author) && <span className="text-[#8a8a8a]"> ({years(book.author)})</span>}
                </dd>
              </div>
              <div>
                <dt className="font-mono text-[10.5px] text-[#666]">Language</dt>
                <dd className="mt-0.5 text-[#d0d0d0]">{languageName(book.language)}</dd>
              </div>
            </dl>
            <div className="mt-5 border-t border-[#191919] pt-4">
              <Link href={`/report?book=${book.slug}`} className="inline-flex items-center gap-2 text-[12.5px] text-[#a9a9a9] hover:text-white">
                <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden>
                  <path d="M2.5 11V1.5h6.2l-1.1 2.2 1.1 2.3H2.5" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" />
                </svg>
                Report this book
              </Link>
              <p className="mt-1 text-[11.5px] leading-[17px] text-[#666]">Copyright problem, wrong details or broken text.</p>
            </div>
          </section>
        </aside>
      </div>

      <section className="mt-16 max-w-[720px]">
        <h2 className="text-[19px] font-medium tracking-[-0.035em] text-white">Reviews</h2>
        <div className="mt-5">
          {me ? (
            <ReviewForm bookId={book.id} mine={me.review} />
          ) : (
            <p className="text-[13px] text-[#8a8a8a]">
              <Link href={`/signin?next=/books/${book.slug}`} className="text-white underline decoration-[#444] underline-offset-[3px]">
                Sign in
              </Link>{" "}
              to rate this book.
            </p>
          )}
        </div>
        <ul className="mt-8 divide-y divide-[#191919] border-y border-[#191919]">
          {(reviews.data?.reviews ?? [])
            .filter((r) => r.text)
            .map((r) => (
              <li key={r.id} className="py-5">
                <div className="flex items-center gap-3">
                  <span className="text-[13px] font-medium text-white">
                    {r.user.username ? <Link href={`/u/${r.user.username}`}>{r.user.name}</Link> : r.user.name}
                  </span>
                  <Stars value={r.rating} />
                  <span className="font-mono text-[10.5px] text-[#555]">{new Date(r.updatedAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}</span>
                </div>
                <p className="mt-2 whitespace-pre-line text-[13.5px] leading-6 text-[#bcbcbc]">{r.text}</p>
              </li>
            ))}
        </ul>
        {!(reviews.data?.reviews ?? []).some((r) => r.text) && <p className="mt-4 text-[13px] text-[#666]">No written reviews yet.</p>}
      </section>

      {others.length > 0 && <BookRow title={`More by ${book.author.name}`} books={others.slice(0, 6)} href={`/authors/${book.author.slug}`} />}
    </div>
  );
}

function languageName(code: string) {
  try {
    return new Intl.DisplayNames(["en"], { type: "language" }).of(code) ?? code;
  } catch {
    return code;
  }
}
