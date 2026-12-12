import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Avatar } from "../../../components/people/Avatar";
import { Pill } from "../../../components/site/ui";
import { apiGet, getMe } from "../../../lib/server";
import { fmtDay, progressLabel, type ChallengeSummary } from "../format";
import { ChallengeInvite, JoinChallenge, LeaveChallenge } from "./ChallengeActions";

export const metadata: Metadata = { title: "Challenge", robots: { index: false } };

interface Data {
  challenge: ChallengeSummary & { inviteCode: string | null; club: { name: string; slug: string } | null; mine: boolean };
  joined: boolean;
  standings: { rank: number; name: string; username: string | null; avatarUrl: string | null; progress: number; done: boolean; you: boolean }[];
}

export default async function ChallengePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ invite?: string }> }) {
  const { id } = await params;
  const { invite } = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [me, { data }] = await Promise.all([getMe(), apiGet<Data>(`/challenges/${id}${invite ? `?invite=${encodeURIComponent(invite)}` : ""}`)]);
  if (!data) notFound();
  const { challenge: c, standings } = data;
  const done = standings.filter((s) => s.done).length;

  return (
    <div className="max-w-[760px]">
      <Link href="/challenges" className="font-mono text-[11px] text-[#666] hover:text-white">
        ← Challenges
      </Link>
      <header className="mt-6 flex flex-wrap items-start justify-between gap-6">
        <div>
          <h1 className="text-[34px] font-medium leading-[40px] tracking-[-0.045em]">
            <span className="block text-white">{c.title}</span>
            <span className="block text-[#a9a9a9]">{progressLabel(c.kind, c.target)} each.</span>
          </h1>
          <p className="mt-4 flex flex-wrap items-center gap-3 font-mono text-[11px] text-[#666]">
            {fmtDay(c.startsOn)} to {fmtDay(c.endsOn)}
            <Pill state={c.state === "running" ? "active" : "off"}>{c.state === "running" ? `${c.daysLeft} ${c.daysLeft === 1 ? "day" : "days"} left` : c.state}</Pill>
            {c.club && (
              <Link href={`/clubs/${c.club.slug}`} className="hover:text-white">
                {c.club.name}
              </Link>
            )}
          </p>
        </div>
        <div className="flex flex-col items-start gap-2">
          {data.joined ? <LeaveChallenge id={c.id} owner={c.mine} /> : c.state !== "ended" && <JoinChallenge id={c.id} invite={invite} signedIn={!!me} />}
        </div>
      </header>

      <section className="mt-12">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="text-[15.5px] font-medium tracking-[-0.01em] text-white">Standings</h2>
          <p className="font-mono text-[10.5px] text-[#666]">
            {done} of {standings.length} there
          </p>
        </div>
        <ol className="mt-4 space-y-4">
          {standings.map((s) => {
            const pct = Math.min(100, (s.progress / c.target) * 100);
            return (
              <li key={`${s.rank}-${s.name}`} className="flex items-center gap-3">
                <span className="w-5 font-mono text-[11px] text-[#666] tabular-nums">{s.rank}</span>
                <Avatar name={s.name} url={s.avatarUrl} size={30} />
                <div className="min-w-0 flex-1">
                  <p className="flex items-baseline justify-between gap-3 text-[13px]">
                    <span className="truncate text-[#e8e8e8]">
                      {s.username ? (
                        <Link href={`/u/${s.username}`} className="hover:underline">
                          {s.name}
                        </Link>
                      ) : (
                        s.name
                      )}
                      {s.you && <span className="ml-1.5 font-mono text-[10px] text-[#666]">you</span>}
                    </span>
                    <span className="shrink-0 font-mono text-[11px] text-[#a9a9a9] tabular-nums">
                      {progressLabel(c.kind, s.progress)}
                      {s.done && " ✓"}
                    </span>
                  </p>
                  <div className="mt-1.5 h-[4px] overflow-hidden rounded-full bg-[#232323]" role="img" aria-label={`${Math.round(pct)}% of the target`}>
                    <div className={`h-full rounded-full ${s.done ? "bg-[#e8e8e8]" : "bg-[#8a8a8a]"}`} style={{ width: `${Math.max(2, pct)}%` }} />
                  </div>
                </div>
              </li>
            );
          })}
        </ol>
      </section>

      {data.joined && c.inviteCode && c.state !== "ended" && (
        <section className="mt-12 max-w-[460px]">
          <h2 className="text-[13.5px] font-medium text-white">Invite friends</h2>
          <p className="mt-1 text-[12px] leading-5 text-[#666]">Anyone with this link can join.</p>
          <div className="mt-3">
            <ChallengeInvite id={c.id} code={c.inviteCode} />
          </div>
        </section>
      )}
    </div>
  );
}
