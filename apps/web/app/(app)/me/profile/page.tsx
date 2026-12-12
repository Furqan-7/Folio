import type { Metadata } from "next";
import Link from "next/link";
import { FREEZE_EVERY_DAYS, MAX_FREEZES, STREAK_DAY_MINUTES } from "@folio/shared";
import { StreakMark } from "../../../components/habit/HeaderHabit";
import { btn, SectionHeading } from "../../../components/site/ui";
import { hoursAndMinutes, type HabitStats } from "../../../lib/habit";
import { apiGet, requireMe } from "../../../lib/server";
import { GoalCard } from "./GoalCard";
import { Heatmap } from "./Heatmap";

export const metadata: Metadata = { title: "Your progress", robots: { index: false } };

function Tile({ label, value, sub }: { label: string; value: React.ReactNode; sub?: React.ReactNode }) {
  return (
    <div className="rounded-[12px] border border-[#232323] bg-[#141414] p-5">
      <p className="font-mono text-[10.5px] text-[#666]">{label}</p>
      <p className="mt-1.5 text-[26px] font-medium leading-none tracking-[-0.02em] text-white tabular-nums">{value}</p>
      {sub && <p className="mt-2 text-[12px] leading-5 text-[#8a8a8a]">{sub}</p>}
    </div>
  );
}

export default async function ProfilePage() {
  const me = await requireMe("/me/profile");
  const { data } = await apiGet<HabitStats>("/me/stats");
  if (!data) throw new Error("Stats failed to load");
  const { streak, daily, totals, goal } = data;
  const earned = data.badges.filter((b) => b.earnedAt);

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <SectionHeading as="h1" title="Your progress," sub={`${me.name.split(" ")[0]}.`} />
        <div className="flex flex-wrap gap-2">
          <Link href="/me/wrapped" className={btn.secondary}>
            Your year in books
          </Link>
          {me.username && (
            <Link href={`/u/${me.username}`} className={btn.text}>
              Public profile
            </Link>
          )}
        </div>
      </div>

      <div className="mt-10 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Tile
          label="Current streak"
          value={
            <span className="flex items-center gap-2">
              {streak.current} {streak.current === 1 ? "day" : "days"}
            </span>
          }
          sub={
            streak.doneToday ? (
              <span className="inline-flex items-center gap-1.5 text-[#d6d6d6]">
                <StreakMark lit size={11} /> Today counts.
              </span>
            ) : streak.atRisk ? (
              streak.freezesNeeded ? `Read today: it will use ${streak.freezesNeeded === 1 ? "a freeze" : `${streak.freezesNeeded} freezes`}.` : "Read today to keep it."
            ) : (
              `${STREAK_DAY_MINUTES} minute of reading or listening starts one.`
            )
          }
        />
        <Tile label="Longest streak" value={`${streak.longest} ${streak.longest === 1 ? "day" : "days"}`} sub={`${streak.freezesLeft} ${streak.freezesLeft === 1 ? "freeze" : "freezes"} left`} />
        <Tile
          label="Today"
          value={hoursAndMinutes(daily.minutes)}
          sub={
            daily.goal ? (
              daily.minutes >= daily.goal ? `Daily goal of ${daily.goal} min reached.` : `${Math.ceil(daily.goal - daily.minutes)} min to your daily goal.`
            ) : (
              <Link href="/settings#habits" className="underline decoration-[#444] underline-offset-[3px] hover:text-white">
                Set a daily goal
              </Link>
            )
          }
        />
        <GoalCard year={goal.year} target={goal.target} done={goal.done} />
      </div>

      <section className="mt-12 rounded-[12px] border border-[#232323] bg-[#141414] p-5 sm:p-6">
        <div className="mb-5 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-[15.5px] font-medium tracking-[-0.01em] text-white">Every day you read</h2>
          <p className="font-mono text-[10.5px] text-[#666]">Reading and listening · {data.timezone.replace("_", " ")}</p>
        </div>
        <Heatmap from={data.heatmap.from} to={data.heatmap.to} days={data.heatmap.days} frozen={streak.frozenDates} />
        <p className="mt-5 max-w-[640px] text-[12px] leading-5 text-[#8a8a8a]">
          A day counts after {STREAK_DAY_MINUTES} minute of reading or listening. Miss a day and a freeze keeps your streak; you get one more for every {FREEZE_EVERY_DAYS}{" "}
          days in a row, and can hold {MAX_FREEZES}.
        </p>
      </section>

      <section className="mt-12">
        <h2 className="text-[15.5px] font-medium tracking-[-0.01em] text-white">All time</h2>
        <dl className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { label: "Time reading", value: hoursAndMinutes(totals.minutesRead) },
            { label: "Time listening", value: hoursAndMinutes(totals.minutesListened) },
            { label: "Pages read", value: totals.pagesRead.toLocaleString("en-IN"), note: `Pages of ${totals.wordsPerPage} words, counted as you move through the text.` },
            { label: "Books finished", value: totals.booksFinished.toLocaleString("en-IN") },
          ].map((s) => (
            <div key={s.label} className="border-t border-[#232323] pt-3">
              <dt className="font-mono text-[10.5px] text-[#666]">{s.label}</dt>
              <dd className="mt-1 text-[18px] text-white tabular-nums">{s.value}</dd>
              {s.note && <dd className="mt-1 text-[11.5px] leading-[17px] text-[#666]">{s.note}</dd>}
            </div>
          ))}
        </dl>
        {data.favouriteGenres.length > 0 && (
          <p className="mt-6 text-[13px] text-[#a9a9a9]">
            Most of your time goes to{" "}
            {data.favouriteGenres.map((g, i) => (
              <span key={g.id}>
                {i > 0 && (i === data.favouriteGenres.length - 1 ? " and " : ", ")}
                <Link href={`/genres/${g.slug}`} className="text-white underline decoration-[#444] underline-offset-[3px] hover:decoration-[#888]">
                  {g.name}
                </Link>
              </span>
            ))}
            .
          </p>
        )}
      </section>

      <section className="mt-12">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="text-[15.5px] font-medium tracking-[-0.01em] text-white">Badges</h2>
          <p className="font-mono text-[10.5px] text-[#666]">
            {earned.length} of {data.badges.length}
          </p>
        </div>
        <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {data.badges.map((b) => (
            <li key={b.id} className={`flex items-start gap-3 rounded-[10px] border p-4 ${b.earnedAt ? "border-[#2e2e2e] bg-[#161616]" : "border-dashed border-[#232323]"}`}>
              <span className={`mt-0.5 flex size-[28px] shrink-0 items-center justify-center rounded-full border ${b.earnedAt ? "border-[#e8e8e8] bg-[#e8e8e8] text-[#111]" : "border-[#333] text-[#555]"}`} aria-hidden>
                <svg width="12" height="12" viewBox="0 0 12 12">
                  {b.earnedAt ? <path d="M2.8 6.2 5 8.3l4.2-4.6" stroke="currentColor" strokeWidth="1.6" fill="none" strokeLinecap="round" strokeLinejoin="round" /> : <circle cx="6" cy="6" r="1.6" fill="currentColor" />}
                </svg>
              </span>
              <div>
                <p className={`text-[13.5px] ${b.earnedAt ? "text-white" : "text-[#8a8a8a]"}`}>{b.title}</p>
                <p className="mt-0.5 text-[12px] leading-5 text-[#666]">{b.description}</p>
                {b.earnedAt && <p className="mt-1 font-mono text-[10px] text-[#666]">Earned {new Date(b.earnedAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}</p>}
              </div>
            </li>
          ))}
        </ul>
      </section>

      {data.recentlyFinished.length > 0 && (
        <section className="mt-12">
          <h2 className="text-[15.5px] font-medium tracking-[-0.01em] text-white">Recently finished</h2>
          <ul className="mt-3 divide-y divide-[#191919] border-y border-[#191919]">
            {data.recentlyFinished.map((b) => (
              <li key={b.id} className="flex items-center justify-between gap-3 py-3">
                <Link href={`/books/${b.slug}`} className="text-[13.5px] text-white hover:underline">
                  {b.title}
                </Link>
                {b.finishedAt && <span className="font-mono text-[10.5px] text-[#666]">{new Date(b.finishedAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}</span>}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
