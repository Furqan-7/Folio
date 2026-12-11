import type { Metadata } from "next";
import Link from "next/link";
import { LEGAL_DOCS } from "./docs";
import { DraftNotice, LegalShell } from "./LegalShell";

export const metadata: Metadata = { title: "Legal", description: "Folio's terms, privacy, cookie, refund, copyright and community policies." };

export default function LegalIndex() {
  return (
    <LegalShell>
      <h1 className="text-[34px] font-medium leading-[40px] tracking-[-0.045em]">
        <span className="block text-white">The fine print.</span>
        <span className="block text-[#a9a9a9]">In plain words.</span>
      </h1>
      <DraftNotice />
      <ul className="mt-10 border-t border-[#191919]">
        {LEGAL_DOCS.map((d) => (
          <li key={d.slug} className="border-b border-[#191919]">
            <Link href={`/legal/${d.slug}`} className="group block py-5">
              <span className="text-[15.5px] font-medium tracking-[-0.01em] text-white group-hover:underline group-hover:decoration-[#555] group-hover:underline-offset-4">
                {d.title}
              </span>
              <span className="mt-1.5 block text-[13px] leading-5 text-[#8a8a8a]">{d.summary}</span>
            </Link>
          </li>
        ))}
      </ul>
    </LegalShell>
  );
}
