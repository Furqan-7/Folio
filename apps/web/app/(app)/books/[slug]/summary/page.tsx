import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Takeaway } from "@folio/shared";
import { Cover } from "../../../../components/books/Cover";
import { btn } from "../../../../components/site/ui";
import { duration, WORDS_PER_MINUTE, type BookDetail } from "../../../../lib/library";
import { apiGet } from "../../../../lib/server";
import { SummaryTabs } from "./SummaryTabs";

type Piece = { text: string; audioUrl: string | null; audioDurationSec: number | null };
export interface Summaries {
  plan: "free" | "premium";
  short: Piece | null;
  long: Piece | { locked: true } | null;
  chapters: { number: number; title: string; text: string }[] | { locked: true; count: number } | null;
  takeaways: Takeaway[] | null;
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { data } = await apiGet<BookDetail>(`/books/${encodeURIComponent((await params).slug)}`);
  return { title: data ? `${data.book.title}: summary` : "Summary" };
}

export default async function SummaryPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const [detail, sums] = await Promise.all([apiGet<BookDetail>(`/books/${encodeURIComponent(slug)}`), apiGet<Summaries>(`/books/${encodeURIComponent(slug)}/summaries`)]);
  if (detail.status === 404) notFound();
  if (!detail.data || !sums.data) throw new Error("Summary failed to load");
  const { book } = detail.data;
  const s = sums.data;
  const nothing = !s.short && !s.long && !s.chapters && !s.takeaways;

  return (
    <div className="max-w-[760px]">
      <Link href={`/books/${book.slug}`} className="text-[12.5px] text-[#8a8a8a] hover:text-white">
        ← {book.title}
      </Link>
      <div className="mt-6 flex items-start gap-6">
        <div className="hidden w-[84px] shrink-0 sm:block">
          <Cover title={book.title} author={book.author.name} coverUrl={book.coverUrl} size="sm" />
        </div>
        <div>
          <h1 className="text-[34px] font-medium leading-[40px] tracking-[-0.045em]">
            <span className="block text-white">{book.title}</span>
            <span className="block text-[#a9a9a9]">in brief.</span>
          </h1>
          <p className="mt-3 font-mono text-[11px] text-[#666]">
            Written by AI in Folio&apos;s own words and reviewed by a person before publishing. The book itself takes {duration(book.readingMinutes)}.
          </p>
        </div>
      </div>

      {nothing ? (
        <div className="mt-12 rounded-[10px] border border-dashed border-[#2b2b2b] px-6 py-10 text-center text-[13.5px] text-[#8a8a8a]">
          There are no summaries of this book yet.
          <div className="mt-5 flex justify-center">
            <Link href={`/read/${book.slug}`} className={btn.primary}>
              Read the book
            </Link>
          </div>
        </div>
      ) : (
        <>
          <SummaryTabs summaries={s} wordsPerMinute={WORDS_PER_MINUTE} />
          {s.takeaways && s.takeaways.length > 0 && (
            <section className="mt-14">
              <h2 className="text-[22px] font-medium tracking-[-0.035em] text-white">Key takeaways</h2>
              <ol className="mt-5 divide-y divide-[#1f1f1f] border-y border-[#1f1f1f]">
                {s.takeaways.map((t, i) => (
                  <li key={i} className="grid grid-cols-[32px_1fr] gap-3 py-5">
                    <span className="font-mono text-[11px] text-[#666]">{String(i + 1).padStart(2, "0")}</span>
                    <div>
                      <p className="text-[15px] font-medium tracking-[-0.015em] text-white">{t.title}</p>
                      <p className="mt-1.5 text-[13.5px] leading-[22px] text-[#bcbcbc]">{t.body}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </section>
          )}
        </>
      )}
    </div>
  );
}
