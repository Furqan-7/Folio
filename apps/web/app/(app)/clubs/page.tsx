import type { Metadata } from "next";
import Link from "next/link";
import { Cover } from "../../components/books/Cover";
import { inputClass } from "../../components/forms/styles";
import { btn, Pill, SectionHeading } from "../../components/site/ui";
import type { BookCard } from "../../lib/library";
import { apiGet, getMe } from "../../lib/server";
import { CreateClub } from "./CreateClub";

export const metadata: Metadata = { title: "Book clubs", description: "Read a book together, chapter by chapter, without spoilers." };

interface ClubCard {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  isPublic: boolean;
  members: number;
  book: BookCard | null;
  role?: "owner" | "member";
}

function ClubTile({ c }: { c: ClubCard }) {
  return (
    <Link href={`/clubs/${c.slug}`} className="flex gap-4 rounded-[12px] border border-[#232323] bg-[#141414] p-4 transition-colors hover:border-[#363636]">
      <div className="w-[52px] shrink-0">{c.book ? <Cover title={c.book.title} author={c.book.author} coverUrl={c.book.coverUrl} /> : <div className="aspect-[2/3] rounded-[4px] border border-dashed border-[#2b2b2b]" />}</div>
      <div className="min-w-0">
        <p className="truncate text-[14px] font-medium text-white">{c.name}</p>
        <p className="mt-0.5 truncate text-[12.5px] text-[#8a8a8a]">{c.book ? `${c.book.title} by ${c.book.author}` : "No book chosen yet"}</p>
        <p className="mt-2 flex items-center gap-2 font-mono text-[10.5px] text-[#666]">
          {c.members} {c.members === 1 ? "member" : "members"}
          {!c.isPublic && <Pill state="off">invite only</Pill>}
          {c.role === "owner" && <Pill state="active">yours</Pill>}
        </p>
      </div>
    </Link>
  );
}

export default async function ClubsPage({ searchParams }: { searchParams: Promise<{ q?: string; book?: string }> }) {
  const sp = await searchParams;
  const q = (sp.q ?? "").trim().slice(0, 60);
  const [me, { data }] = await Promise.all([getMe(), apiGet<{ clubs: ClubCard[]; mine: ClubCard[] }>(`/clubs${q ? `?q=${encodeURIComponent(q)}` : ""}`)]);
  if (!data) throw new Error("Clubs failed to load");
  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-6">
        <SectionHeading as="h1" title="Book clubs." sub="Read together, without spoilers." lead="Posts about a chapter stay hidden from members who haven't reached it yet." />
        {me ? (
          <div className="w-full max-w-[420px]">
            <CreateClub bookSlug={sp.book} />
          </div>
        ) : (
          <Link href="/signin?next=/clubs" className={btn.primary}>
            Sign in to start a club
          </Link>
        )}
      </div>

      {data.mine.length > 0 && (
        <section className="mt-12">
          <h2 className="text-[15.5px] font-medium tracking-[-0.01em] text-white">Your clubs</h2>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {data.mine.map((c) => (
              <ClubTile key={c.id} c={c} />
            ))}
          </div>
        </section>
      )}

      <section className="mt-12">
        <div className="flex flex-wrap items-baseline justify-between gap-4">
          <h2 className="text-[15.5px] font-medium tracking-[-0.01em] text-white">Open clubs</h2>
          <form action="/clubs" role="search" className="flex gap-2">
            <input name="q" defaultValue={q} placeholder="Search clubs" aria-label="Search clubs" className={`${inputClass} h-[34px] w-[220px]`} />
          </form>
        </div>
        {data.clubs.length ? (
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {data.clubs.map((c) => (
              <ClubTile key={c.id} c={c} />
            ))}
          </div>
        ) : (
          <p className="mt-4 text-[13px] text-[#8a8a8a]">{q ? `No open clubs match “${q}”.` : "No open clubs yet. Start the first one."}</p>
        )}
      </section>
    </div>
  );
}
