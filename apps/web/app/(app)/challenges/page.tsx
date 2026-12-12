import type { Metadata } from "next";
import Link from "next/link";
import { Pill, SectionHeading } from "../../components/site/ui";
import { apiGet, requireMe } from "../../lib/server";
import { CreateChallenge } from "./CreateChallenge";
import { progressLabel, type ChallengeSummary } from "./format";

export const metadata: Metadata = { title: "Challenges", robots: { index: false } };

export default async function ChallengesPage({ searchParams }: { searchParams: Promise<{ club?: string }> }) {
  await requireMe("/challenges");
  const { club: clubSlug } = await searchParams;
  const [{ data }, clubRes] = await Promise.all([
    apiGet<{ challenges: (ChallengeSummary & { members: number; you: { rank: number; progress: number; done: boolean } | null })[]; open: (ChallengeSummary & { club: string; clubSlug: string })[] }>("/me/challenges"),
    clubSlug ? apiGet<{ club: { slug: string; name: string }; me: unknown }>(`/clubs/${encodeURIComponent(clubSlug)}`) : null,
  ]);
  if (!data) throw new Error("Challenges failed to load");
  const club = clubRes?.data?.me ? clubRes.data.club : undefined;

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-6">
        <SectionHeading as="h1" title="Challenges." sub="Read more, together." lead="Set a number of minutes or books by a date, invite friends or your club, and see who gets there." />
        <div className="w-full max-w-[460px]">
          <CreateChallenge club={club} />
        </div>
      </div>

      {data.open.length > 0 && (
        <section className="mt-12">
          <h2 className="text-[15.5px] font-medium tracking-[-0.01em] text-white">In your clubs</h2>
          <ul className="mt-3 divide-y divide-[#191919] border-y border-[#191919]">
            {data.open.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <Link href={`/challenges/${c.id}`} className="text-[13.5px] text-white hover:underline">
                  {c.title}
                </Link>
                <span className="font-mono text-[10.5px] text-[#666]">
                  {c.club} · {progressLabel(c.kind, c.target)} by {c.endsOn}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="mt-12">
        <h2 className="text-[15.5px] font-medium tracking-[-0.01em] text-white">Yours</h2>
        {data.challenges.length ? (
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {data.challenges.map((c) => {
              const pct = c.you ? Math.min(100, (c.you.progress / c.target) * 100) : 0;
              return (
                <Link key={c.id} href={`/challenges/${c.id}`} className="rounded-[12px] border border-[#232323] bg-[#141414] p-5 transition-colors hover:border-[#363636]">
                  <div className="flex items-start justify-between gap-3">
                    <p className="text-[14px] font-medium text-white">{c.title}</p>
                    <Pill state={c.state === "running" ? "active" : "off"}>{c.state === "running" ? `${c.daysLeft} ${c.daysLeft === 1 ? "day" : "days"} left` : c.state}</Pill>
                  </div>
                  <p className="mt-1 font-mono text-[10.5px] text-[#666]">
                    {progressLabel(c.kind, c.target)} · {c.members} {c.members === 1 ? "reader" : "readers"}
                  </p>
                  <div className="mt-4 h-[4px] overflow-hidden rounded-full bg-[#232323]">
                    <div className="h-full rounded-full bg-[#e8e8e8]" style={{ width: `${Math.max(2, pct)}%` }} />
                  </div>
                  {c.you && (
                    <p className="mt-2 text-[12px] text-[#8a8a8a]">
                      {progressLabel(c.kind, c.you.progress)} · {c.you.done ? "done" : `#${c.you.rank}`}
                    </p>
                  )}
                </Link>
              );
            })}
          </div>
        ) : (
          <p className="mt-3 text-[13px] text-[#8a8a8a]">You&apos;re not in any challenges yet.</p>
        )}
      </section>
    </div>
  );
}
