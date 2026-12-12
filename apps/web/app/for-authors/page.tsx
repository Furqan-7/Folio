import { CHECK_KEYS, CHECK_LABEL, SUBMISSION_LIMITS } from "@folio/shared";
import type { Metadata } from "next";
import Link from "next/link";
import { Band, PageHero, PageShell } from "../components/site/PageShell";
import { ButtonLink, CellGrid } from "../components/site/ui";

export const metadata: Metadata = {
  title: "For authors",
  description: "Share your book on Folio: what you can send, how review works and what you get.",
};

const link = "text-[#e8e8e8] underline decoration-[#444] underline-offset-[3px] hover:text-white";
const mb = (bytes: number) => `${Math.round(bytes / 1024 / 1024)} MB`;

const KINDS = [
  {
    title: "Your own book",
    body: "You wrote it and hold the rights. You keep your copyright: you give Folio permission to host it, and the book page says it is shared with your permission.",
  },
  {
    title: "A public domain book",
    body: "Free to share in both India (every author and translator died more than 60 years ago) and the US (published 96 or more years ago). You give the dates; we check them.",
  },
  {
    title: "An openly licensed book",
    body: "Published under CC0, CC BY or CC BY-SA. You tell us which, with a link to where it is published under that licence, and we credit it as the licence asks.",
  },
];

const STEPS = [
  { n: "01", title: "Send it in", body: `Upload an EPUB or PDF (up to ${mb(SUBMISSION_LIMITS.maxFileBytes)}), with an optional cover, the title, author, language, up to three genres and a short description. Then choose how you have the right to share it.` },
  { n: "02", title: "Automatic checks", body: "As soon as it arrives, Folio runs six checks. If the file can't be read, carries a virus, or fails the copyright rules, it is turned down straight away with the reason, so you can fix it and send it again." },
  { n: "03", title: "A person reviews it", body: "Someone on the Folio team looks at the results and your declaration, then approves it, asks you for changes, or turns it down with a reason. You get an email and an in-app notice at every step." },
  { n: "04", title: "It goes live", body: "An approved book is imported into the library and published. Readers can find it, shelve it, read it and review it like any other book." },
];

const GETS = [
  { title: "Readers who read daily", body: "Your book sits next to the classics, in search, genres and recommendations, for readers building a daily habit." },
  { title: "Credit on the page", body: "The book page shows who added it, linking to your public profile if you have one." },
  { title: "Read and heard", body: "Readers can listen with their device's voice on any book. The team can also add AI narration and reviewed summaries to submitted books." },
  { title: "Free for readers", body: "The whole library is free to read. Nobody pays to read your book, and Folio does not charge you to submit it." },
];

export default function ForAuthorsPage() {
  return (
    <PageShell>
      <PageHero
        eyebrow="For authors"
        title="Share your book."
        sub="With readers who read every day."
        lead="Folio hosts books that can be shared freely. If you wrote one, or found a public domain or openly licensed book that isn't here yet, you can send it in. Every book is checked and reviewed by a person before it goes live."
      >
        <div className="mt-8 flex flex-wrap gap-3">
          <ButtonLink href="/submit" variant="primary">
            Submit a book
          </ButtonLink>
          <ButtonLink href="/legal/submission-guidelines" variant="secondary">
            Read the guidelines
          </ButtonLink>
        </div>
      </PageHero>

      <div className="mt-[80px]">
        <CellGrid
          cells={KINDS.map((k) => (
            <div key={k.title} className="p-6 md:p-8">
              <h2 className="text-[15.5px] font-medium leading-5 tracking-[-0.01em] text-white">{k.title}</h2>
              <p className="mt-3 text-[13.5px] leading-[21px] text-[#a8a8a8]">{k.body}</p>
            </div>
          ))}
        />
      </div>

      <Band id="how" title="How review works." sub="Four steps, all in the open.">
        <ol className="border-t border-[#191919]">
          {STEPS.map((s) => (
            <li key={s.n} className="grid gap-2 border-b border-[#191919] py-6 sm:grid-cols-[48px_minmax(0,1fr)]">
              <span className="font-mono text-[11px] text-[#555]">{s.n}</span>
              <div>
                <h3 className="text-[17px] font-medium tracking-[-0.03em] text-white">{s.title}</h3>
                <p className="mt-2 text-[14px] leading-[22px] text-[#a8a8a8]">{s.body}</p>
              </div>
            </li>
          ))}
        </ol>
        <div className="mt-8">
          <p className="font-mono text-[11px] text-[#666]">The six checks</p>
          <ul className="mt-3 flex flex-wrap gap-2">
            {CHECK_KEYS.map((k) => (
              <li key={k} className="rounded-full border border-[#333] px-2.5 py-[3px] text-[12px] text-[#bcbcbc]">
                {CHECK_LABEL[k]}
              </li>
            ))}
          </ul>
          <p className="mt-4 text-[13px] leading-5 text-[#8a8a8a]">
            You can follow each check and the review on your{" "}
            <Link href="/submissions" className={link}>
              submissions page
            </Link>
            .
          </p>
        </div>
      </Band>

      <Band title="What you get." sub="And what it costs.">
        <div className="grid gap-4 sm:grid-cols-2">
          {GETS.map((g) => (
            <div key={g.title} className="rounded-[10px] border border-[#232323] bg-[#141414] p-5">
              <h3 className="text-[15.5px] font-medium tracking-[-0.01em] text-white">{g.title}</h3>
              <p className="mt-2 text-[13.5px] leading-[21px] text-[#a8a8a8]">{g.body}</p>
            </div>
          ))}
        </div>
      </Band>

      <Band title="Before you send." sub="So it goes through first time.">
        <ul className="space-y-3 text-[14px] leading-[22px] text-[#a8a8a8]">
          <li>Confirm your email address first. You can send up to {SUBMISSION_LIMITS.perDay} books a day.</li>
          <li>Send a file with real text. A scanned PDF of page images can&rsquo;t be read; a book needs at least {SUBMISSION_LIMITS.minWords.toLocaleString("en")} words.</li>
          <li>For an old book, check the translator too. A modern translation of an old book is usually still under copyright.</li>
          <li>Don&rsquo;t send copies from &ldquo;free PDF&rdquo; sites or lending libraries. They are usually not free to share.</li>
          <li>Your file stays private while it is reviewed. If it is turned down, you can delete it from your submissions page.</li>
        </ul>
        <p className="mt-6 text-[13px] text-[#8a8a8a]">
          Something unclear?{" "}
          <Link href="/contact?topic=submission" className={link}>
            Ask us
          </Link>{" "}
          before you send it.
        </p>
      </Band>
    </PageShell>
  );
}
