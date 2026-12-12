import type { Metadata } from "next";
import Link from "next/link";
import { Stars } from "../../../components/books/BookCard";
import { Cover } from "../../../components/books/Cover";
import { Avatar } from "../../../components/people/Avatar";
import { ButtonLink, SectionHeading } from "../../../components/site/ui";
import { hoursAndMinutes } from "../../../lib/habit";
import type { BookCard } from "../../../lib/library";
import { apiGet, requireMe } from "../../../lib/server";

export const metadata: Metadata = { title: "Friends", robots: { index: false } };

interface FeedItem {
  kind: "reading" | "finished" | "want" | "review" | "badge";
  at: string;
  user: { id: string; name: string; username: string | null; avatarUrl: string | null };
  book: BookCard | null;
  rating: number | null;
  text: string | null;
  badge: { id: string; title: string; description: string } | null;
}
interface Board {
  period: "week" | "month";
  from: string;
  to: string;
  rows: { rank: number; id: string; name: string; username: string | null; avatarUrl: string | null; minutes: number; finished: number; you: boolean }[];
}

const VERB: Record<FeedItem["kind"], string> = { reading: "started reading", finished: "finished", want: "wants to read", review: "reviewed", badge: "earned" };

function ago(iso: string) {
  const s = (Date.now() - Date.parse(iso)) / 1000;
  if (s < 3600) return `${Math.max(1, Math.floor(s / 60))} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  const d = Math.floor(s / 86400);
  return d === 1 ? "yesterday" : `${d} days ago`;
}

export default async function FeedPage({ searchParams }: { searchParams: Promise<{ period?: string }> }) {
  await requireMe("/me/feed");
  const period = (await searchParams).period === "month" ? "month" : "week";
  const [feed, board] = await Promise.all([apiGet<{ items: FeedItem[]; following: number }>("/me/feed"), apiGet<Board>(`/me/leaderboard?period=${period}`)]);
  if (!feed.data || !board.data) throw new Error("Friends failed to load");
  const { items, following } = feed.data;

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-6">
        <SectionHeading as="h1" title="Friends." sub="What the people you follow are reading." />
        <div className="flex flex-wrap gap-2">
          <ButtonLink href="/people" variant="secondary">
            Find readers
          </ButtonLink>
          <ButtonLink href="/clubs" variant="secondary">
            Book clubs
          </ButtonLink>
          <ButtonLink href="/challenges" variant="secondary">
            Challenges
          </ButtonLink>
        </div>
      </div>

      <div className="mt-12 grid gap-12 lg:grid-cols-[1fr_340px]">
        <section aria-labelledby="feed">
          <h2 id="feed" className="text-[15.5px] font-medium tracking-[-0.01em] text-white">
            Last 30 days
          </h2>
          {items.length ? (
            <ul className="mt-3 divide-y divide-[#191919] border-y border-[#191919]">
              {items.map((i, n) => {
                const who = i.user.username ? (
                  <Link href={`/u/${i.user.username}`} className="text-white hover:underline">
                    {i.user.name}
                  </Link>
                ) : (
                  <span className="text-white">{i.user.name}</span>
                );
                return (
                  <li key={`${i.kind}-${i.user.id}-${i.at}-${n}`} className="flex gap-4 py-4">
                    <Avatar name={i.user.name} url={i.user.avatarUrl} size={36} />
                    <div className="min-w-0 flex-1">
                      <p className="text-[13.5px] leading-5 text-[#a9a9a9]">
                        {who} {VERB[i.kind]}{" "}
                        {i.book ? (
                          <Link href={`/books/${i.book.slug}`} className="text-[#e8e8e8] hover:underline">
                            {i.book.title}
                          </Link>
                        ) : (
                          <span className="text-[#e8e8e8]">{i.badge?.title}</span>
                        )}
                        {i.book && <span className="text-[#8a8a8a]"> by {i.book.author}</span>}
                      </p>
                      {i.kind === "review" && i.rating !== null && <Stars value={i.rating} className="mt-1.5" />}
                      {i.kind === "review" && i.text && <p className="mt-2 line-clamp-4 whitespace-pre-line text-[13px] leading-[21px] text-[#bcbcbc]">{i.text}</p>}
                      {i.kind === "badge" && i.badge && <p className="mt-1 text-[12px] text-[#666]">{i.badge.description}</p>}
                      <p className="mt-1.5 font-mono text-[10.5px] text-[#666]">{ago(i.at)}</p>
                    </div>
                    {i.book && (
                      <Link href={`/books/${i.book.slug}`} className="w-[44px] shrink-0">
                        <Cover title={i.book.title} author={i.book.author} coverUrl={i.book.coverUrl} />
                      </Link>
                    )}
                  </li>
                );
              })}
            </ul>
          ) : (
            <div className="mt-4 rounded-[12px] border border-dashed border-[#2b2b2b] p-6">
              <p className="text-[13.5px] text-white">{following ? "Nothing new yet." : "You're not following anyone yet."}</p>
              <p className="mt-1 text-[12.5px] leading-5 text-[#8a8a8a]">
                {following
                  ? "When people you follow start, finish or review a book, it shows up here. Readers who keep their reading private never appear."
                  : "Find friends who have public profiles and follow them to see what they read."}
              </p>
              {!following && (
                <div className="mt-4">
                  <ButtonLink href="/people" variant="primary">
                    Find readers
                  </ButtonLink>
                </div>
              )}
            </div>
          )}
        </section>

        <aside aria-labelledby="board">
          <div className="flex items-baseline justify-between gap-3">
            <h2 id="board" className="text-[15.5px] font-medium tracking-[-0.01em] text-white">
              Leaderboard
            </h2>
            <div className="flex gap-3 font-mono text-[11px]">
              {(["week", "month"] as const).map((p) => (
                <Link key={p} href={`/me/feed?period=${p}`} aria-current={p === period ? "page" : undefined} className={p === period ? "text-white" : "text-[#666] hover:text-white"}>
                  This {p}
                </Link>
              ))}
            </div>
          </div>
          <p className="mt-1 text-[12px] text-[#666]">Minutes read and listened, you and the people you follow.</p>
          <ol className="mt-4 divide-y divide-[#191919] rounded-[12px] border border-[#232323] bg-[#141414]">
            {board.data.rows.map((r) => (
              <li key={r.id} className={`flex items-center gap-3 px-4 py-3 ${r.you ? "bg-[#181818]" : ""}`}>
                <span className="w-5 font-mono text-[11px] text-[#666] tabular-nums">{r.rank}</span>
                <Avatar name={r.name} url={r.avatarUrl} size={28} />
                <span className="min-w-0 flex-1 truncate text-[13px] text-[#e8e8e8]">
                  {r.username && !r.you ? (
                    <Link href={`/u/${r.username}`} className="hover:underline">
                      {r.name}
                    </Link>
                  ) : (
                    r.name
                  )}
                  {r.you && <span className="ml-1.5 font-mono text-[10.5px] text-[#666]">you</span>}
                </span>
                <span className="text-right">
                  <span className="block text-[13px] text-white tabular-nums">{hoursAndMinutes(r.minutes)}</span>
                  {r.finished > 0 && <span className="block font-mono text-[10px] text-[#666]">{r.finished} finished</span>}
                </span>
              </li>
            ))}
          </ol>
        </aside>
      </div>
    </div>
  );
}
