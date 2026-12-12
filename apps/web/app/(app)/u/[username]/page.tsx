import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BookCard, Stars } from "../../../components/books/BookCard";
import { Avatar } from "../../../components/people/Avatar";
import { ButtonLink } from "../../../components/site/ui";
import { hoursAndMinutes } from "../../../lib/habit";
import type { BookCard as Card } from "../../../lib/library";
import { apiGet, getMe } from "../../../lib/server";
import type { SocialState } from "../../../lib/types";
import { Heatmap } from "../../me/profile/Heatmap";
import { FollowButton } from "./FollowButton";

interface Profile {
  profile: { id: string; name: string; username: string; avatarUrl: string | null; bio: string | null; joinedAt: string; isPublic: boolean };
  self: boolean;
  social: SocialState;
  stats: {
    streak: { current: number; longest: number };
    heatmap: { from: string; to: string; days: { date: string; read: number; listen: number }[] };
    totals: { minutesRead: number; minutesListened: number; pagesRead: number; booksFinished: number };
    goal: { year: number; target: number | null; done: number };
    favouriteGenres: { id: number; name: string; slug: string }[];
    badges: { id: string; title: string; description: string; earnedAt: string | null }[];
    badgeCount: number;
  };
  reading: (Card & { progressPercent: number })[];
  finished: (Card & { finishedAt: string | null })[];
  reviews: { rating: number; text: string | null; updatedAt: string; bookSlug: string; bookTitle: string; author: string }[];
}

async function load(username: string) {
  const { status, data } = await apiGet<Profile>(`/users/${encodeURIComponent(username)}`);
  if (status === 404 || !data) notFound();
  return data;
}

export async function generateMetadata({ params }: { params: Promise<{ username: string }> }): Promise<Metadata> {
  const { username } = await params;
  const { data } = await apiGet<Profile>(`/users/${encodeURIComponent(username)}`);
  if (!data) return { title: "Profile" };
  return {
    title: `${data.profile.name} (@${data.profile.username})`,
    description: data.profile.bio ?? `${data.profile.name} reads on Folio.`,
    robots: data.profile.isPublic ? undefined : { index: false },
  };
}

const fmtDate = (d: string) => new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

export default async function PublicProfile({ params }: { params: Promise<{ username: string }> }) {
  const { username } = await params;
  const [data, me] = await Promise.all([load(username), getMe()]);
  const { profile: p, stats, social } = data;
  const n = (x: number, one: string, many: string) => `${x.toLocaleString("en-IN")} ${x === 1 ? one : many}`;

  return (
    <div className="max-w-[960px]">
      {data.self && !p.isPublic && (
        <p className="mb-8 rounded-[7px] border border-[#2b2b2b] bg-[#141414] px-3 py-2.5 text-[12.5px] text-[#d6d6d6]">
          Only you can see this page. Make your profile public in{" "}
          <Link href="/settings#profile" className="underline decoration-[#444] underline-offset-[3px]">
            settings
          </Link>{" "}
          to share it.
        </p>
      )}
      <header className="flex flex-wrap items-start gap-6">
        <Avatar name={p.name} url={p.avatarUrl} size={88} />
        <div className="min-w-0 flex-1">
          <h1 className="text-[34px] font-medium leading-[40px] tracking-[-0.045em]">
            <span className="block text-white">{p.name}</span>
            <span className="block text-[#a9a9a9]">@{p.username}</span>
          </h1>
          {p.bio && <p className="mt-4 max-w-[560px] text-[14px] leading-[22px] text-[#bcbcbc]">{p.bio}</p>}
          <p className="mt-4 flex flex-wrap gap-x-5 gap-y-1 font-mono text-[11px] text-[#666]">
            <Link href={`/u/${p.username}/followers`} className="hover:text-white">
              <span className="text-[#e8e8e8]">{social.followers}</span> {social.followers === 1 ? "follower" : "followers"}
            </Link>
            <Link href={`/u/${p.username}/following`} className="hover:text-white">
              <span className="text-[#e8e8e8]">{social.following}</span> following
            </Link>
            <span>Joined {new Date(p.joinedAt).toLocaleDateString("en-IN", { month: "long", year: "numeric" })}</span>
            {social.followsYou && <span className="text-[#a9a9a9]">Follows you</span>}
          </p>
        </div>
        <div>
          {data.self ? (
            <ButtonLink href="/settings#profile" variant="secondary">
              Edit profile
            </ButtonLink>
          ) : (
            <FollowButton username={p.username} initial={social} signedIn={!!me} />
          )}
        </div>
      </header>

      <dl className="mt-12 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: "Current streak", value: n(stats.streak.current, "day", "days") },
          { label: "Longest streak", value: n(stats.streak.longest, "day", "days") },
          { label: "Time with books", value: hoursAndMinutes(stats.totals.minutesRead + stats.totals.minutesListened) },
          { label: "Books finished", value: stats.totals.booksFinished.toLocaleString("en-IN") },
        ].map((s) => (
          <div key={s.label} className="rounded-[12px] border border-[#232323] bg-[#141414] p-5">
            <dt className="font-mono text-[10.5px] text-[#666]">{s.label}</dt>
            <dd className="mt-1.5 text-[22px] font-medium leading-none tracking-[-0.02em] text-white tabular-nums">{s.value}</dd>
          </div>
        ))}
      </dl>

      <section className="mt-10 rounded-[12px] border border-[#232323] bg-[#141414] p-5 sm:p-6">
        <h2 className="mb-5 text-[15.5px] font-medium tracking-[-0.01em] text-white">Every day {p.name.split(" ")[0]} read</h2>
        <Heatmap from={stats.heatmap.from} to={stats.heatmap.to} days={stats.heatmap.days} frozen={[]} />
      </section>

      {stats.favouriteGenres.length > 0 && (
        <p className="mt-6 text-[13px] text-[#a9a9a9]">
          Reads mostly{" "}
          {stats.favouriteGenres.map((g, i) => (
            <span key={g.id}>
              {i > 0 && (i === stats.favouriteGenres.length - 1 ? " and " : ", ")}
              <Link href={`/genres/${g.slug}`} className="text-white underline decoration-[#444] underline-offset-[3px] hover:decoration-[#888]">
                {g.name}
              </Link>
            </span>
          ))}
          .
        </p>
      )}

      {data.reading.length > 0 && (
        <section className="mt-12">
          <h2 className="text-[15.5px] font-medium tracking-[-0.01em] text-white">Reading now</h2>
          <div className="mt-5 grid grid-cols-2 gap-x-5 gap-y-9 sm:grid-cols-3 md:grid-cols-6">
            {data.reading.map((b) => (
              <BookCard key={b.id} book={b} progress={b.progressPercent} />
            ))}
          </div>
        </section>
      )}

      {data.finished.length > 0 && (
        <section className="mt-12">
          <h2 className="text-[15.5px] font-medium tracking-[-0.01em] text-white">Finished</h2>
          <div className="mt-5 grid grid-cols-2 gap-x-5 gap-y-9 sm:grid-cols-3 md:grid-cols-6">
            {data.finished.map((b) => (
              <BookCard key={b.id} book={b} />
            ))}
          </div>
        </section>
      )}

      {data.reviews.length > 0 && (
        <section className="mt-12">
          <h2 className="text-[15.5px] font-medium tracking-[-0.01em] text-white">Reviews</h2>
          <ul className="mt-3 divide-y divide-[#191919] border-y border-[#191919]">
            {data.reviews.map((r) => (
              <li key={r.bookSlug} className="py-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <Link href={`/books/${r.bookSlug}`} className="text-[13.5px] text-white hover:underline">
                    {r.bookTitle} <span className="text-[#8a8a8a]">by {r.author}</span>
                  </Link>
                  <span className="flex items-center gap-2 font-mono text-[10.5px] text-[#666]">
                    <Stars value={r.rating} /> {fmtDate(r.updatedAt)}
                  </span>
                </div>
                {r.text && <p className="mt-2 max-w-[680px] whitespace-pre-line text-[13px] leading-[21px] text-[#bcbcbc]">{r.text}</p>}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="mt-12">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="text-[15.5px] font-medium tracking-[-0.01em] text-white">Badges</h2>
          <p className="font-mono text-[10.5px] text-[#666]">
            {stats.badges.length} of {stats.badgeCount}
          </p>
        </div>
        {stats.badges.length ? (
          <ul className="mt-4 flex flex-wrap gap-2">
            {stats.badges.map((b) => (
              <li key={b.id} title={b.description} className="rounded-full border border-[#2e2e2e] bg-[#161616] px-3 py-1.5 text-[12.5px] text-[#e8e8e8]">
                {b.title}
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-[13px] text-[#8a8a8a]">No badges yet.</p>
        )}
      </section>
    </div>
  );
}
