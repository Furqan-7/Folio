import type { Metadata } from "next";
import Link from "next/link";
import { Band, PageHero, PageShell } from "../components/site/PageShell";
import { ButtonLink, CellGrid } from "../components/site/ui";
import { publicGet } from "../lib/server";

export const metadata: Metadata = {
  title: "About",
  description: "Why Folio exists, how we choose books and who is behind it.",
};

interface SiteStats {
  books: number;
  authors: number;
  languages: number;
  narrated: number;
  summarized: number;
}

/**
 * The people behind Folio. Left empty until the business supplies real names and roles: the page
 * then says so plainly instead of showing made-up people.
 */
const TEAM: { name: string; role: string; note?: string }[] = [];

const PRINCIPLES = [
  {
    title: "Only books we can share",
    body: "Every book is public domain in both India and the US, or shared by its author or under an open licence. Each one is checked against both countries' rules, translators included, before it goes live.",
  },
  {
    title: "Read, listen, understand",
    body: "The same book as text, as narration that follows along sentence by sentence, and as summaries and a companion that answer questions without spoiling what you haven't reached.",
  },
  {
    title: "A small daily habit",
    body: "A few minutes a day adds up. Folio counts real reading and listening time, keeps a streak with freezes for busy days, and reminds you only when you ask it to.",
  },
];

const PROMISES = [
  "Summaries are written in fresh words, never copied passages, and an editor reviews each one before it is published.",
  "AI narration is only made for books that are public domain or licensed for it, and it is always labelled as an AI voice.",
  "Every number we show you, from your streak to the counts on this page, is counted from real data. We don't invent figures.",
  "If a book shouldn't be here, anyone can report it and we take it down while we look.",
];

const n = (v: number) => v.toLocaleString("en-IN");

export default async function AboutPage() {
  const stats = await publicGet<SiteStats>("/site/stats", 300);
  const cells = stats
    ? [
        { value: stats.books, label: stats.books === 1 ? "book to read" : "books to read" },
        { value: stats.authors, label: stats.authors === 1 ? "author" : "authors" },
        { value: stats.narrated, label: "with AI narration" },
        { value: stats.summarized, label: "with reviewed summaries" },
      ]
    : null;

  return (
    <PageShell>
      <PageHero
        eyebrow="About Folio"
        title="Great books, every day."
        sub="Free to read."
        lead="Folio is a library of public domain and openly licensed books that you can read, listen to and come back to every day. We want the books that shaped how people think to be as easy to pick up as a phone."
      />

      <div className="mt-[80px]">
        <CellGrid
          cells={PRINCIPLES.map((p) => (
            <div key={p.title} className="p-6 md:p-8">
              <h2 className="text-[15.5px] font-medium leading-5 tracking-[-0.01em] text-white">{p.title}</h2>
              <p className="mt-3 text-[13.5px] leading-[21px] text-[#a8a8a8]">{p.body}</p>
            </div>
          ))}
        />
      </div>

      <Band title="The library today." sub="Counted, not estimated.">
        {cells ? (
          <>
            <CellGrid
              cols={4}
              cells={cells.map((c) => (
                <div key={c.label} className="px-5 py-6">
                  <p className="text-[34px] font-medium leading-[40px] tracking-[-0.045em] text-white">{n(c.value)}</p>
                  <p className="mt-1 text-[13px] text-[#8a8a8a]">{c.label}</p>
                </div>
              ))}
            />
            <p className="mt-4 font-mono text-[11px] text-[#666]">
              Live from the library{stats && stats.languages > 1 ? ` · in ${stats.languages} languages` : ""}. Updated every few minutes.
            </p>
          </>
        ) : (
          <p className="text-[14px] leading-[22px] text-[#a8a8a8]">The library counts can't be loaded right now. Try again in a minute.</p>
        )}
      </Band>

      <Band title="How books get in." sub="Rights first.">
        <div className="space-y-4 text-[14px] leading-[22px] text-[#a8a8a8]">
          <p>
            Most books come from{" "}
            <a href="https://standardebooks.org" className="text-[#e8e8e8] underline decoration-[#444] underline-offset-[3px] hover:text-white">
              Standard Ebooks
            </a>{" "}
            and from Project Gutenberg, through an official mirror. Others are sent in by readers and authors, and go through file, virus, duplicate,
            rights and content checks and a person&rsquo;s review.
          </p>
          <p>
            A book is only published when it is free to share in both India (the author and any translator died more than 60 years ago) and the US
            (published 96 or more years ago), or when its author or an open licence lets us share it.
          </p>
          <p className="flex flex-wrap gap-x-5 gap-y-2 pt-2">
            <Link href="/legal/copyright" className="text-[#e8e8e8] underline decoration-[#444] underline-offset-[3px] hover:text-white">
              Copyright and takedown
            </Link>
            <Link href="/for-authors" className="text-[#e8e8e8] underline decoration-[#444] underline-offset-[3px] hover:text-white">
              Share your own book
            </Link>
          </p>
        </div>
      </Band>

      <Band title="What we promise." sub="And keep to.">
        <ul className="border-t border-[#191919]">
          {PROMISES.map((p) => (
            <li key={p} className="border-b border-[#191919] py-4 text-[14px] leading-[22px] text-[#bcbcbc]">
              {p}
            </li>
          ))}
        </ul>
      </Band>

      <Band title="The team." sub="The people behind it.">
        {TEAM.length ? (
          <ul className="grid gap-4 sm:grid-cols-2">
            {TEAM.map((m) => (
              <li key={m.name} className="rounded-[10px] border border-[#232323] bg-[#141414] p-5">
                <p className="text-[15.5px] font-medium tracking-[-0.01em] text-white">{m.name}</p>
                <p className="mt-1 font-mono text-[11px] text-[#666]">{m.role}</p>
                {m.note && <p className="mt-3 text-[13px] leading-5 text-[#a8a8a8]">{m.note}</p>}
              </li>
            ))}
          </ul>
        ) : (
          <p className="rounded-[10px] border border-dashed border-[#3a3a3a] px-4 py-3 text-[13px] leading-5 text-[#a8a8a8]">
            Names and roles will be added here before Folio launches. Until then, you can reach the people who run Folio through the{" "}
            <Link href="/contact" className="text-[#e8e8e8] underline decoration-[#444] underline-offset-[3px] hover:text-white">
              contact page
            </Link>
            .
          </p>
        )}
      </Band>

      <section className="mt-[120px] border-t border-[#191919] py-16 text-center">
        <h2 className="text-[34px] font-medium leading-[40px] tracking-[-0.045em]">
          <span className="block text-white">Start with one chapter.</span>
          <span className="block text-[#a9a9a9]">See where it takes you.</span>
        </h2>
        <div className="mt-8 flex justify-center gap-3">
          <ButtonLink href="/signup" variant="primary">
            Start reading free
          </ButtonLink>
          <ButtonLink href="/library" variant="secondary">
            Browse the library
          </ButtonLink>
        </div>
      </section>
    </PageShell>
  );
}
