import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BookCard } from "../../../../components/books/BookCard";
import { hoursAndMinutes } from "../../../../lib/habit";
import { apiGet, requireMe } from "../../../../lib/server";
import { MonthChart } from "./MonthChart";
import { ShareWrapped } from "./ShareWrapped";
import type { Wrapped } from "./types";

export const metadata: Metadata = { title: "Wrapped", robots: { index: false } };

const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const day = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "long" });

function Block({ eyebrow, title, sub, children }: { eyebrow: string; title: React.ReactNode; sub?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <section className="border-t border-[#191919] py-14">
      <p className="font-mono text-[11px] text-[#666]">{eyebrow}</p>
      <h2 className="mt-3 text-[34px] font-medium leading-[40px] tracking-[-0.045em]">
        <span className="block text-white">{title}</span>
        {sub && <span className="block text-[#a9a9a9]">{sub}</span>}
      </h2>
      {children && <div className="mt-8">{children}</div>}
    </section>
  );
}

export default async function WrappedYear({ params }: { params: Promise<{ year: string }> }) {
  const { year } = await params;
  if (!/^\d{4}$/.test(year)) notFound();
  await requireMe(`/me/wrapped/${year}`);
  const [{ data: w }, { data: years }] = await Promise.all([apiGet<Wrapped>(`/me/wrapped/${year}`), apiGet<{ years: number[] }>("/me/wrapped")]);
  if (!w) notFound();
  const t = w.totals;

  if (t.minutes === 0 && t.booksFinished === 0)
    return (
      <div className="max-w-[640px]">
        <h1 className="text-[34px] font-medium leading-[40px] tracking-[-0.045em]">
          <span className="block text-white">{w.year}.</span>
          <span className="block text-[#a9a9a9]">Nothing read yet.</span>
        </h1>
        <p className="mt-6 text-[14px] text-[#8a8a8a]">Read or listen to something and this page fills in.</p>
      </div>
    );

  return (
    <div className="max-w-[880px]">
      <header className="flex flex-wrap items-end justify-between gap-6 pb-14">
        <div>
          <p className="font-mono text-[11px] text-[#666]">Wrapped · {w.name}</p>
          <h1 className="mt-3 text-[56px] font-medium leading-[60px] tracking-[-0.05em]">
            <span className="block text-white">{w.year}</span>
            <span className="block text-[#a9a9a9]">{w.complete ? "in books." : "in books, so far."}</span>
          </h1>
        </div>
        <div className="flex flex-col items-start gap-3">
          <ShareWrapped w={w} />
          {years && years.years.length > 1 && (
            <nav aria-label="Other years" className="flex gap-3 font-mono text-[11px]">
              {years.years.map((y) => (
                <Link key={y} href={`/me/wrapped/${y}`} aria-current={String(y) === year ? "page" : undefined} className={String(y) === year ? "text-white" : "text-[#666] hover:text-white"}>
                  {y}
                </Link>
              ))}
            </nav>
          )}
        </div>
      </header>

      <Block
        eyebrow="Time"
        title={`${hoursAndMinutes(t.minutes)} with books.`}
        sub={`${hoursAndMinutes(t.minutesRead)} reading, ${hoursAndMinutes(t.minutesListened)} listening.`}
      >
        <dl className="grid gap-3 sm:grid-cols-4">
          {[
            ["Days you read", t.daysRead.toLocaleString("en-IN")],
            ["Pages read", t.pagesRead.toLocaleString("en-IN")],
            ["Longest streak", `${w.longestStreak.days} ${w.longestStreak.days === 1 ? "day" : "days"}`],
            ["Biggest day", w.biggestDay ? hoursAndMinutes(w.biggestDay.minutes) : "None"],
          ].map(([label, value]) => (
            <div key={label} className="rounded-[12px] border border-[#232323] bg-[#141414] p-5">
              <dt className="font-mono text-[10.5px] text-[#666]">{label}</dt>
              <dd className="mt-1.5 text-[22px] font-medium tracking-[-0.02em] text-white tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
        {w.longestStreak.from && w.longestStreak.days > 1 && (
          <p className="mt-4 text-[12.5px] text-[#8a8a8a]">
            Your longest run was {day(w.longestStreak.from)} to {day(w.longestStreak.to!)}.
          </p>
        )}
      </Block>

      <Block
        eyebrow="When"
        title={w.bestMonth ? `${MONTH_NAMES[w.bestMonth - 1]} was your month.` : "Every month."}
        sub={[w.bestWeekday && `${w.bestWeekday}s were your day`, w.timeOfDay && `mostly ${w.timeOfDay.label}`].filter(Boolean).join(", ") + "."}
      >
        <MonthChart monthly={w.monthly} best={w.bestMonth} />
      </Block>

      {w.topBooks.length > 0 && (
        <Block eyebrow="Books" title={`${t.booksFinished} ${t.booksFinished === 1 ? "book" : "books"} finished.`} sub={w.goal ? `Your goal was ${w.goal.target}. ${w.goal.done >= w.goal.target ? "You made it." : `${w.goal.target - w.goal.done} to go.`}` : `Most time with ${w.topBooks[0]!.title}.`}>
          <p className="mb-4 text-[13px] text-[#a9a9a9]">Where your time went</p>
          <div className="grid grid-cols-2 gap-x-5 gap-y-9 sm:grid-cols-3 md:grid-cols-5">
            {w.topBooks.map((b) => (
              <div key={b.id}>
                <BookCard book={b} />
                <p className="mt-1 font-mono text-[10.5px] text-[#8a8a8a]">You: {hoursAndMinutes(b.minutes)}</p>
              </div>
            ))}
          </div>
          {w.finished.length > 0 && (
            <>
              <p className="mb-3 mt-12 text-[13px] text-[#a9a9a9]">Finished</p>
              <ol className="divide-y divide-[#191919] border-y border-[#191919]">
                {w.finished.map((b, i) => (
                  <li key={b.id} className="flex items-baseline justify-between gap-3 py-2.5 text-[13px]">
                    <Link href={`/books/${b.slug}`} className="text-[#e8e8e8] hover:underline">
                      <span className="mr-3 font-mono text-[10.5px] text-[#666]">{i + 1}</span>
                      {b.title} <span className="text-[#8a8a8a]">by {b.author}</span>
                    </Link>
                    <span className="shrink-0 font-mono text-[10.5px] text-[#666]">{new Date(b.finishedAt).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}</span>
                  </li>
                ))}
              </ol>
            </>
          )}
        </Block>
      )}

      {(w.topGenres.length > 0 || w.topAuthors.length > 0) && (
        <Block
          eyebrow="Taste"
          title={w.topGenres[0] ? `Mostly ${w.topGenres[0].name.toLowerCase()}.` : `Mostly ${w.topAuthors[0]!.name}.`}
          sub={w.topAuthors[0] ? `Your author of the year: ${w.topAuthors[0].name}.` : undefined}
        >
          <div className="grid gap-8 sm:grid-cols-2">
            {[
              ["Genres", w.topGenres, "/genres/"],
              ["Authors", w.topAuthors, "/authors/"],
            ].map(([label, list, base]) => (
              <div key={label as string}>
                <p className="font-mono text-[10.5px] text-[#666]">{label as string}</p>
                <ol className="mt-2 space-y-2">
                  {(list as { name: string; slug: string; minutes: number }[]).map((g) => (
                    <li key={g.slug} className="flex items-baseline justify-between gap-3 text-[13.5px]">
                      <Link href={`${base}${g.slug}`} className="text-[#e8e8e8] hover:underline">
                        {g.name}
                      </Link>
                      <span className="font-mono text-[10.5px] text-[#8a8a8a]">{hoursAndMinutes(g.minutes)}</span>
                    </li>
                  ))}
                </ol>
              </div>
            ))}
          </div>
        </Block>
      )}

      {(w.savedLine || t.highlights > 0) && (
        <Block eyebrow="Lines you kept" title={`${t.highlights} ${t.highlights === 1 ? "highlight" : "highlights"}.`} sub={t.reviews ? `${t.reviews} ${t.reviews === 1 ? "review" : "reviews"}${t.averageRating ? `, ${t.averageRating} stars on average` : ""}.` : undefined}>
          {w.savedLine && (
            <figure className="max-w-[640px] rounded-[12px] border border-[#232323] bg-[#141414] p-6">
              <blockquote className="font-serif text-[18px] leading-[28px] text-white">“{w.savedLine.quote}”</blockquote>
              <figcaption className="mt-3 text-[12.5px] text-[#8a8a8a]">
                {w.savedLine.bookTitle}, {w.savedLine.author}
              </figcaption>
            </figure>
          )}
        </Block>
      )}

      {w.badges.length > 0 && (
        <Block eyebrow="Badges" title={`${w.badges.length} ${w.badges.length === 1 ? "badge" : "badges"} earned.`}>
          <ul className="flex flex-wrap gap-2">
            {w.badges.map((b) => (
              <li key={b.id} className="rounded-full border border-[#2e2e2e] bg-[#161616] px-3 py-1.5 text-[12.5px] text-[#e8e8e8]">
                {b.title}
              </li>
            ))}
          </ul>
        </Block>
      )}

      <p className="border-t border-[#191919] pt-8 font-mono text-[10.5px] leading-[17px] text-[#555]">
        Counted from your reading and listening time in your own time zone. Only you can see this page; sharing makes an image on your device.
      </p>
    </div>
  );
}
