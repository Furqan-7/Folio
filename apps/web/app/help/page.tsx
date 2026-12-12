import type { Metadata } from "next";
import Link from "next/link";
import { FAQS } from "../components/site/faq/shared";
import { PageHero, PageShell } from "../components/site/PageShell";
import { ButtonLink } from "../components/site/ui";
import { HELP_ARTICLES, HELP_CATEGORIES, HELP_FAQS, helpCategory } from "./articles";
import { HelpSearch } from "./HelpSearch";

export const metadata: Metadata = {
  title: "Help center",
  description: "Guides and answers for reading, listening, streaks, your account and Premium on Folio.",
};

export default function HelpPage() {
  const faqs = [...FAQS, ...HELP_FAQS];
  return (
    <PageShell>
      <PageHero eyebrow="Help center" title="How can we help?" sub="Guides and answers." lead="Short guides to everything in Folio. Search, or pick a topic below.">
        <HelpSearch entries={HELP_ARTICLES.map((a) => ({ slug: a.slug, title: a.title, summary: a.summary, category: helpCategory(a.category).title }))} />
      </PageHero>

      <section aria-labelledby="topics" className="mt-[100px]">
        <h2 id="topics" className="font-mono text-[11px] text-[#666]">
          Guides by topic
        </h2>
        <div className="mt-4 grid border-t border-[#191919] md:grid-cols-2">
          {HELP_CATEGORIES.map((c, i) => (
            <div key={c.id} className={`border-b border-[#191919] py-7 md:px-8 ${i % 2 ? "md:border-l" : "md:pl-0"}`}>
              <h3 className="text-[17px] font-medium tracking-[-0.03em] text-white">{c.title}</h3>
              <p className="mt-1 text-[13px] text-[#8a8a8a]">{c.sub}</p>
              <ul className="mt-4 space-y-2">
                {HELP_ARTICLES.filter((a) => a.category === c.id).map((a) => (
                  <li key={a.slug}>
                    <Link href={`/help/${a.slug}`} className="text-[13.5px] text-[#d6d6d6] underline decoration-[#333] underline-offset-[3px] hover:text-white hover:decoration-[#777]">
                      {a.title}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>

      <section id="faq" aria-labelledby="faq-h" className="mt-[120px] grid scroll-mt-[80px] gap-10 md:grid-cols-[minmax(0,320px)_minmax(0,1fr)] md:gap-16">
        <h2 id="faq-h" className="text-[26px] font-medium leading-[32px] tracking-[-0.04em]">
          <span className="block text-white">Common questions.</span>
          <span className="block text-[#a9a9a9]">Short answers.</span>
        </h2>
        <div className="border-t border-[#191919]">
          {faqs.map((f) => (
            <details key={f.q} className="group border-b border-[#191919]">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-6 py-5 text-[15px] font-medium tracking-[-0.01em] text-white [&::-webkit-details-marker]:hidden">
                {f.q}
                <span aria-hidden className="text-[18px] font-normal leading-none text-[#666] transition-transform group-open:rotate-45">
                  +
                </span>
              </summary>
              <p className="pb-5 pr-10 text-[14px] leading-[22px] text-[#a8a8a8]">{f.a}</p>
            </details>
          ))}
        </div>
      </section>

      <section className="mt-[120px] flex flex-col items-start justify-between gap-6 rounded-[10px] border border-[#232323] bg-[#141414] p-8 shadow-[0_20px_60px_-20px_rgba(0,0,0,0.8)] md:flex-row md:items-center">
        <div>
          <h2 className="text-[17px] font-medium tracking-[-0.03em] text-white">Still stuck?</h2>
          <p className="mt-1 text-[13.5px] leading-5 text-[#a8a8a8]">Write to us and a person will reply by email.</p>
        </div>
        <ButtonLink href="/contact?topic=help" variant="primary">
          Contact us
        </ButtonLink>
      </section>
    </PageShell>
  );
}
