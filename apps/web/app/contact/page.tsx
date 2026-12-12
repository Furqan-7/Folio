import { CONTACT_TOPICS, type ContactTopic } from "@folio/shared";
import type { Metadata } from "next";
import Link from "next/link";
import { Op, OPERATOR } from "../legal/operator";
import { PageHero, PageShell } from "../components/site/PageShell";
import { getMe } from "../lib/server";
import { ContactForm } from "./ContactForm";

export const metadata: Metadata = {
  title: "Contact",
  description: "Write to the Folio team about your account, billing, a book or anything else.",
};

const OTHER = [
  { href: "/help", title: "Help center", body: "Guides to reading, listening, streaks and your account." },
  { href: "/report", title: "Report a book", body: "A copyright problem, wrong details or harmful content." },
  { href: "/for-authors", title: "For authors", body: "How to send in a book and how review works." },
];

export default async function ContactPage({ searchParams }: { searchParams: Promise<{ topic?: string }> }) {
  const [{ topic: raw }, me] = await Promise.all([searchParams, getMe()]);
  const topic: ContactTopic = CONTACT_TOPICS.includes(raw as ContactTopic) ? (raw as ContactTopic) : "general";

  return (
    <PageShell>
      <PageHero
        eyebrow="Contact"
        title="Write to us."
        sub="A person reads every message."
        lead="Questions about your account, a payment, a book you sent in, or something that doesn't work. We reply by email."
      />
      <div className="mt-[72px] grid gap-14 lg:grid-cols-[minmax(0,620px)_minmax(0,1fr)] lg:gap-20">
        <div className="relative min-w-0">
          <ContactForm topic={topic} name={me?.name ?? ""} email={me?.email ?? ""} />
        </div>
        <aside className="min-w-0 space-y-10">
          <div>
            <p className="font-mono text-[11px] text-[#666]">Email</p>
            <p className="mt-2 text-[14px] text-[#e8e8e8]">
              <Op k="supportEmail" />
            </p>
            {!OPERATOR.supportEmail && <p className="mt-2 text-[12.5px] leading-5 text-[#8a8a8a]">The support address is added before launch. Until then, use the form.</p>}
          </div>
          <div>
            <p className="font-mono text-[11px] text-[#666]">Other ways</p>
            <ul className="mt-3 border-t border-[#191919]">
              {OTHER.map((o) => (
                <li key={o.href} className="border-b border-[#191919]">
                  <Link href={o.href} className="group block py-4">
                    <span className="text-[14px] font-medium tracking-[-0.01em] text-white group-hover:underline group-hover:decoration-[#555] group-hover:underline-offset-4">{o.title}</span>
                    <span className="mt-1 block text-[12.5px] leading-5 text-[#8a8a8a]">{o.body}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </aside>
      </div>
    </PageShell>
  );
}
