import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Cover } from "../../../components/books/Cover";
import { Avatar } from "../../../components/people/Avatar";
import { ButtonLink, Pill } from "../../../components/site/ui";
import type { BookCard } from "../../../lib/library";
import { apiGet, getMe } from "../../../lib/server";
import { DeletePost, InviteLink, JoinClub, LeaveOrDelete, PostForm } from "./ClubActions";

interface ClubPage {
  club: { slug: string; name: string; description: string | null; isPublic: boolean; createdAt: string; inviteCode: string | null };
  book: (BookCard & { chapterCount?: number }) | null;
  me: { role: "owner" | "member"; chapter: number | null; finished: boolean } | null;
  members: { name: string; username: string | null; avatarUrl: string | null; role: "owner" | "member"; chapter: number | null; percent: number | null; you: boolean }[];
  posts: { id: string; chapter: number | null; text: string | null; hidden: boolean; own: boolean; canDelete: boolean; createdAt: string; name: string; username: string | null; avatarUrl: string | null }[];
}

export const metadata: Metadata = { robots: { index: false } };

const when = (d: string) => new Date(d).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

export default async function Club({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ invite?: string }> }) {
  const { slug } = await params;
  const { invite } = await searchParams;
  const [me, res] = await Promise.all([getMe(), apiGet<ClubPage>(`/clubs/${encodeURIComponent(slug)}${invite ? `?invite=${encodeURIComponent(invite)}` : ""}`)]);
  if (!res.data) notFound();
  const { club, book, members, posts } = res.data;
  const mine = res.data.me;
  const chapterCount = book ? (await apiGet<{ book: { chapterCount: number } }>(`/books/${book.slug}`)).data?.book.chapterCount ?? null : null;

  return (
    <div>
      <Link href="/clubs" className="font-mono text-[11px] text-[#666] hover:text-white">
        ← Book clubs
      </Link>
      <header className="mt-6 flex flex-wrap items-start gap-6">
        {book && (
          <Link href={`/books/${book.slug}`} className="w-[88px] shrink-0">
            <Cover title={book.title} author={book.author} coverUrl={book.coverUrl} />
          </Link>
        )}
        <div className="min-w-0 flex-1">
          <h1 className="text-[34px] font-medium leading-[40px] tracking-[-0.045em]">
            <span className="block text-white">{club.name}</span>
            <span className="block text-[#a9a9a9]">{book ? `Reading ${book.title}.` : "A book club."}</span>
          </h1>
          {club.description && <p className="mt-4 max-w-[560px] whitespace-pre-line text-[14px] leading-[22px] text-[#bcbcbc]">{club.description}</p>}
          <p className="mt-4 flex flex-wrap items-center gap-3 font-mono text-[11px] text-[#666]">
            {members.length} {members.length === 1 ? "member" : "members"}
            <Pill state={club.isPublic ? "active" : "off"}>{club.isPublic ? "open" : "invite only"}</Pill>
          </p>
        </div>
        <div className="flex flex-col items-start gap-3">
          {mine ? (
            <>
              {book && (
                <ButtonLink href={`/read/${book.slug}`} variant="primary">
                  {mine.chapter ? `Continue, chapter ${mine.chapter}` : "Start reading"}
                </ButtonLink>
              )}
              <LeaveOrDelete slug={club.slug} owner={mine.role === "owner"} />
            </>
          ) : (
            <JoinClub slug={club.slug} invite={invite} signedIn={!!me} />
          )}
        </div>
      </header>

      <div className="mt-12 grid gap-12 lg:grid-cols-[1fr_300px]">
        <section aria-labelledby="discussion">
          <h2 id="discussion" className="text-[15.5px] font-medium tracking-[-0.01em] text-white">
            Discussion
          </h2>
          {mine ? (
            <>
              <div className="mt-4">
                <PostForm slug={club.slug} chapterCount={chapterCount} myChapter={mine.chapter} />
              </div>
              {posts.length ? (
                <ul className="mt-6 divide-y divide-[#191919] border-y border-[#191919]">
                  {posts.map((p) => (
                    <li key={p.id} className="flex gap-3 py-4">
                      <Avatar name={p.name} url={p.avatarUrl} size={32} />
                      <div className="min-w-0 flex-1">
                        <p className="flex flex-wrap items-baseline gap-x-2 text-[13px]">
                          {p.username ? (
                            <Link href={`/u/${p.username}`} className="text-white hover:underline">
                              {p.name}
                            </Link>
                          ) : (
                            <span className="text-white">{p.name}</span>
                          )}
                          {p.chapter && <span className="font-mono text-[10.5px] text-[#8a8a8a]">Chapter {p.chapter}</span>}
                          <span className="font-mono text-[10.5px] text-[#666]">{when(p.createdAt)}</span>
                          {p.canDelete && <DeletePost slug={club.slug} id={p.id} />}
                        </p>
                        {p.hidden ? (
                          <p className="mt-1.5 rounded-[7px] border border-dashed border-[#2b2b2b] px-3 py-2 text-[12.5px] text-[#8a8a8a]">
                            Hidden until you reach chapter {p.chapter}. You&apos;re on chapter {mine.chapter ?? 1}.
                          </p>
                        ) : (
                          <p className="mt-1.5 whitespace-pre-line text-[13.5px] leading-[22px] text-[#d6d6d6]">{p.text}</p>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-6 text-[13px] text-[#8a8a8a]">No posts yet. Start the conversation.</p>
              )}
            </>
          ) : (
            <p className="mt-3 text-[13px] text-[#8a8a8a]">Join the club to read and write in the discussion.</p>
          )}
        </section>

        <aside className="space-y-8">
          {mine && club.inviteCode && (
            <div>
              <h2 className="text-[13.5px] font-medium text-white">Invite friends</h2>
              <p className="mt-1 text-[12px] leading-5 text-[#666]">Anyone with this link can join{club.isPublic ? "" : ", even though the club is invite only"}.</p>
              <div className="mt-3">
                <InviteLink slug={club.slug} code={club.inviteCode} />
              </div>
            </div>
          )}
          <div>
            <h2 className="text-[13.5px] font-medium text-white">Members</h2>
            <ul className="mt-3 space-y-3">
              {members.map((m, i) => (
                <li key={`${m.name}-${i}`} className="flex items-center gap-3">
                  <Avatar name={m.name} url={m.avatarUrl} size={28} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] text-[#e8e8e8]">
                      {m.name}
                      {m.you && <span className="ml-1.5 font-mono text-[10px] text-[#666]">you</span>}
                      {m.role === "owner" && <span className="ml-1.5 font-mono text-[10px] text-[#666]">started it</span>}
                    </span>
                    {book && (
                      <span className="mt-1 block h-[3px] overflow-hidden rounded-full bg-[#232323]" aria-label={`${Math.round(m.percent ?? 0)}% read`}>
                        <span className="block h-full rounded-full bg-[#e8e8e8]" style={{ width: `${Math.max(2, m.percent ?? 0)}%` }} />
                      </span>
                    )}
                  </span>
                  {book && <span className="font-mono text-[10.5px] text-[#666]">{m.chapter ? `ch. ${m.chapter}` : "not started"}</span>}
                </li>
              ))}
            </ul>
          </div>
          {mine && (
            <div>
              <h2 className="text-[13.5px] font-medium text-white">Read more together</h2>
              <p className="mt-1 text-[12px] leading-5 text-[#666]">Set the club a challenge: minutes or books by a date.</p>
              <div className="mt-3">
                <ButtonLink href={`/challenges?club=${club.slug}`} variant="secondary">
                  Start a challenge
                </ButtonLink>
              </div>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
