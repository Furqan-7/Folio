import type { Metadata } from "next";
import Link from "next/link";
import { SectionHeading } from "../../components/site/ui";
import type { BookDetail } from "../../lib/library";
import { getMe, publicGet } from "../../lib/server";
import { ReportForm } from "./ReportForm";

export const metadata: Metadata = { title: "Report a book", description: "Tell us about a copyright problem or anything wrong with a book on Folio." };

export default async function ReportPage({ searchParams }: { searchParams: Promise<{ book?: string }> }) {
  const { book: slug } = await searchParams;
  const [me, found] = await Promise.all([getMe(), slug && /^[a-z0-9-]{1,120}$/.test(slug) ? publicGet<BookDetail>(`/books/${slug}`, 60) : null]);
  const book = found ? { slug: found.book.slug, title: found.book.title, author: found.book.author.name } : null;
  return (
    <div className="max-w-[640px]">
      <SectionHeading as="h1" title="Report a book," sub="and we'll look into it." />
      <p className="mt-5 text-[14px] leading-[22px] text-[#8a8a8a]">
        Rights holders: no account needed. Tell us who you are and what you hold; we act on credible claims quickly, as our{" "}
        <Link href="/legal/copyright" className="text-[#d6d6d6] underline decoration-[#444] underline-offset-[3px] hover:text-white">
          copyright and takedown policy
        </Link>{" "}
        explains. Readers: broken text, wrong dates or anything harmful, tell us here too.
      </p>
      <div className="mt-10 border-t border-[#191919] pt-10">
        <ReportForm book={book} signedIn={!!me} />
      </div>
    </div>
  );
}
