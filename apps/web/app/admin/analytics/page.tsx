import { TRACKED_FEATURES } from "@folio/shared";
import Link from "next/link";
import { CellGrid } from "../../components/site/ui";
import { hoursAndMinutes } from "../../lib/habit";
import { apiGet } from "../../lib/server";
import { PageHead, Panel, Stat, td, th } from "../ui";
import { DailyChart } from "./DailyChart";

export const metadata = { title: "Analytics" };

type Feature = (typeof TRACKED_FEATURES)[number];
interface Analytics {
  days: number;
  readers: { accounts: number; newAccounts: number; premium: number; dau: number; wau: number; mau: number };
  daily: { date: string; readers: number; readMinutes: number; listenMinutes: number; signups: number }[];
  time: { readMinutes: number; listenMinutes: number; sessions: number; readers: number; finished: number };
  streaks: { live: number; d1: number; d7: number; d30: number; d100: number; longest: number; withFreeze: number };
  cohorts: { week: string; size: number; w1: number | null; w2: number | null; w3: number | null; w4: number | null }[];
  topBooks: { slug: string; title: string; readers: number; minutes: number; listenMinutes: number; finished: number }[];
  features: { feature: Feature; uses: number; readers: number }[];
}

const FEATURE_LABEL: Record<Feature, string> = {
  share_card: "Shared a card",
  wrapped_view: "Opened Wrapped",
  wrapped_share: "Shared Wrapped",
  summary_view: "Read a summary",
  ask: "Asked the book",
  explain: "Explained a passage",
  listen: "Listened (sessions)",
  download: "Downloaded a book",
  club_post: "Posted in a club",
  challenge_join: "Joined a challenge",
};

const PERIODS = [7, 30, 90];
const n = (v: number) => v.toLocaleString("en-IN");
const pct = (part: number, whole: number) => (whole ? `${Math.round((part / whole) * 100)}%` : "–");
const weekOf = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });

export default async function AdminAnalytics({ searchParams }: { searchParams: Promise<{ days?: string }> }) {
  const { days: raw } = await searchParams;
  const days = PERIODS.includes(Number(raw)) ? Number(raw) : 30;
  const { data: a } = await apiGet<Analytics>(`/admin/analytics?days=${days}`);
  if (!a) return <PageHead title="Analytics" sub="The API didn't answer. Is it running?" />;
  const totalMinutes = a.time.readMinutes + a.time.listenMinutes;

  return (
    <>
      <PageHead
        title="Analytics"
        sub="Counted from reading sessions, accounts, shelves and feature use. Nothing is sampled or estimated. Days are UTC."
        actions={
          <nav aria-label="Period" className="flex gap-1">
            {PERIODS.map((p) => (
              <Link
                key={p}
                href={`/admin/analytics?days=${p}`}
                aria-current={p === days ? "page" : undefined}
                className={`rounded-[7px] px-3 py-1.5 text-[12.5px] ${p === days ? "bg-[#1d1d1d] text-white" : "text-[#8a8a8a] hover:text-white"}`}
              >
                {p} days
              </Link>
            ))}
          </nav>
        }
      />

      <h2 className="mb-1 font-mono text-[11px] text-[#666]">Readers</h2>
      <CellGrid
        cols={4}
        cells={[
          <Stat key="d" label="Read today" value={n(a.readers.dau)} />,
          <Stat key="w" label="Read in the last 7 days" value={n(a.readers.wau)} />,
          <Stat key="m" label="Read in the last 30 days" value={n(a.readers.mau)} />,
          <Stat key="a" label={`Accounts · ${n(a.readers.newAccounts)} new in ${days} days`} value={n(a.readers.accounts)} />,
        ]}
      />
      <p className="mt-3 text-[12.5px] text-[#8a8a8a]">
        {n(a.readers.premium)} on Premium ({pct(a.readers.premium, a.readers.accounts)} of accounts). Read in the last 30 days counts anyone with a reading or
        listening session.
      </p>

      <div className="mt-10 grid gap-5 lg:grid-cols-2">
        <Panel title="Readers each day">
          <div className="p-5">
            <DailyChart rows={a.daily} label={`Readers each day, last ${days} days`} series={[{ key: "readers", label: "Readers", color: "#c4c4c4" }]} />
          </div>
        </Panel>
        <Panel title="Time each day">
          <div className="p-5">
            <DailyChart
              rows={a.daily}
              unit="minutes"
              label={`Minutes read and listened each day, last ${days} days`}
              series={[
                { key: "readMinutes", label: "Reading", color: "#c4c4c4" },
                { key: "listenMinutes", label: "Listening", color: "#6a6a6a" },
              ]}
            />
          </div>
        </Panel>
      </div>

      <h2 className="mb-1 mt-12 font-mono text-[11px] text-[#666]">Last {days} days</h2>
      <CellGrid
        cols={4}
        cells={[
          <Stat key="t" label="Time with books" value={hoursAndMinutes(totalMinutes)} />,
          <Stat key="l" label={`Listening · ${pct(a.time.listenMinutes, totalMinutes)}`} value={hoursAndMinutes(a.time.listenMinutes)} />,
          <Stat key="s" label={`Sessions · ${n(a.time.readers)} readers`} value={n(a.time.sessions)} />,
          <Stat key="f" label="Books finished" value={n(a.time.finished)} />,
        ]}
      />

      <div className="mt-10 grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <Panel title="Streaks" aside={<span className="font-mono text-[10.5px] text-[#666]">live: active today or yesterday</span>}>
          <div className="p-5">
            <p className="text-[13px] text-[#a8a8a8]">
              <span className="text-[22px] font-semibold tracking-[-0.04em] text-white tabular-nums">{n(a.streaks.live)}</span> readers with a live streak ·
              longest ever {n(a.streaks.longest)} days · {n(a.streaks.withFreeze)} holding a freeze
            </p>
            <table className="mt-5 w-full">
              <thead>
                <tr className="border-b border-[#1f1f1f]">
                  <th className={`${th} pl-0`}>Streak length</th>
                  <th className={`${th} text-right`}>Readers</th>
                  <th className={`${th} w-[45%]`}>
                    <span className="sr-only">Share</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {(
                  [
                    ["1–6 days", a.streaks.d1],
                    ["7–29 days", a.streaks.d7],
                    ["30–99 days", a.streaks.d30],
                    ["100+ days", a.streaks.d100],
                  ] as const
                ).map(([label, v]) => (
                  <tr key={label} className="border-b border-[#1a1a1a]">
                    <td className={`${td} pl-0`}>{label}</td>
                    <td className={`${td} text-right tabular-nums`}>{n(v)}</td>
                    <td className={td}>
                      <span className="block h-[6px] rounded-r-[3px] bg-[#c4c4c4]" style={{ width: a.streaks.live ? `${(v / a.streaks.live) * 100}%` : 0 }} aria-hidden />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>

        <Panel title="Feature use" aside={<span className="font-mono text-[10.5px] text-[#666]">last {days} days</span>}>
          <table className="w-full">
            <thead>
              <tr className="border-b border-[#1f1f1f]">
                <th className={`${th} pl-5`}>Feature</th>
                <th className={`${th} text-right`}>Uses</th>
                <th className={`${th} pr-5 text-right`}>Readers</th>
              </tr>
            </thead>
            <tbody>
              {[...a.features]
                .sort((x, y) => y.uses - x.uses)
                .map((f) => (
                  <tr key={f.feature} className="border-b border-[#1a1a1a] last:border-0">
                    <td className={`${td} pl-5`}>{FEATURE_LABEL[f.feature] ?? f.feature}</td>
                    <td className={`${td} text-right tabular-nums`}>{n(f.uses)}</td>
                    <td className={`${td} pr-5 text-right tabular-nums`}>{n(f.readers)}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </Panel>
      </div>

      <Panel title="Retention by sign-up week" className="mt-5" aside={<span className="font-mono text-[10.5px] text-[#666]">share who read in each later week</span>}>
        {a.cohorts.length === 0 ? (
          <p className="p-5 text-[13px] text-[#8a8a8a]">No sign-ups in the last eight weeks.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px]">
              <thead>
                <tr className="border-b border-[#1f1f1f]">
                  <th className={`${th} pl-5`}>Signed up, week of</th>
                  <th className={`${th} text-right`}>Readers</th>
                  {[1, 2, 3, 4].map((k) => (
                    <th key={k} className={`${th} text-center`}>
                      Week {k}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {a.cohorts.map((c) => (
                  <tr key={c.week} className="border-b border-[#1a1a1a] last:border-0">
                    <td className={`${td} pl-5`}>{weekOf(c.week)}</td>
                    <td className={`${td} text-right tabular-nums`}>{n(c.size)}</td>
                    {([c.w1, c.w2, c.w3, c.w4] as (number | null)[]).map((v, k) => {
                      const share = v === null || !c.size ? null : v / c.size;
                      return (
                        <td key={k} className="px-1.5 py-1.5">
                          <span
                            className="flex h-[30px] items-center justify-center rounded-[4px] text-[12px] tabular-nums"
                            style={
                              share === null
                                ? { border: "1px dashed #2b2b2b", color: "#555" }
                                : { background: `rgba(255,255,255,${0.04 + share * 0.5})`, color: share > 0.55 ? "#0f0f0f" : "#e8e8e8" }
                            }
                            title={share === null ? "Week not over yet" : `${v} of ${c.size} readers`}
                          >
                            {share === null ? "–" : `${Math.round(share * 100)}%`}
                          </span>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="px-5 pb-4 pt-2 text-[12px] text-[#666]">Week 1 is the week after the sign-up week. A dash means that week hasn&rsquo;t finished yet.</p>
          </div>
        )}
      </Panel>

      <Panel title="Most read books" className="mt-5" aside={<span className="font-mono text-[10.5px] text-[#666]">by time, last {days} days</span>}>
        {a.topBooks.length === 0 ? (
          <p className="p-5 text-[13px] text-[#8a8a8a]">No reading in this period.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px]">
              <thead>
                <tr className="border-b border-[#1f1f1f]">
                  <th className={`${th} pl-5`}>Book</th>
                  <th className={`${th} text-right`}>Readers</th>
                  <th className={`${th} text-right`}>Time</th>
                  <th className={`${th} text-right`}>Of it listening</th>
                  <th className={`${th} pr-5 text-right`}>Finished</th>
                </tr>
              </thead>
              <tbody>
                {a.topBooks.map((b) => (
                  <tr key={b.slug} className="border-b border-[#1a1a1a] last:border-0">
                    <td className={`${td} pl-5`}>
                      <Link href={`/books/${b.slug}`} className="underline decoration-[#444] underline-offset-[3px] hover:text-white">
                        {b.title}
                      </Link>
                    </td>
                    <td className={`${td} text-right tabular-nums`}>{n(b.readers)}</td>
                    <td className={`${td} text-right tabular-nums`}>{hoursAndMinutes(b.minutes)}</td>
                    <td className={`${td} text-right tabular-nums`}>{pct(b.listenMinutes, b.minutes)}</td>
                    <td className={`${td} pr-5 text-right tabular-nums`}>{n(b.finished)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </>
  );
}
