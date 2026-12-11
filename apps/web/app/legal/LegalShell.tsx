import Link from "next/link";
import type { ReactNode } from "react";
import { Nav } from "../components/site/Nav";
import { Footer } from "../components/site/cta/Footer";
import { container } from "../components/site/ui";
import { LEGAL_DOCS } from "./docs";

export function LegalShell({ active, children }: { active?: string; children: ReactNode }) {
  return (
    <div className="min-h-screen overflow-x-clip">
      <Nav />
      <div className={`${container} grid grid-cols-[minmax(0,1fr)] gap-12 pt-16 lg:grid-cols-[220px_minmax(0,1fr)] lg:gap-20 lg:pt-24`}>
        <aside className="min-w-0 lg:sticky lg:top-10 lg:self-start">
          <p className="font-mono text-[11px] text-[#666]">Legal</p>
          <nav aria-label="Legal pages" className="mt-4 flex gap-x-5 gap-y-2.5 overflow-x-auto pb-2 lg:flex-col lg:overflow-visible lg:pb-0">
            {LEGAL_DOCS.map((d) => (
              <Link
                key={d.slug}
                href={`/legal/${d.slug}`}
                aria-current={active === d.slug ? "page" : undefined}
                className={`whitespace-nowrap text-[13px] transition-colors ${active === d.slug ? "text-white" : "text-[#8a8a8a] hover:text-white"}`}
              >
                {d.title}
              </Link>
            ))}
          </nav>
        </aside>
        <main className="min-w-0 max-w-[680px]">{children}</main>
      </div>
      <Footer />
    </div>
  );
}

export function DraftNotice() {
  return (
    <div className="mt-8 rounded-[10px] border border-dashed border-[#3a3a3a] px-4 py-3 text-[12.5px] leading-5 text-[#a8a8a8]">
      <span className="font-mono text-[11px] text-[#e8e8e8]">Draft</span> · Written in plain language and not yet reviewed by a lawyer. It isn’t in
      force until Folio launches. Dashed boxes are details still to be filled in.
    </div>
  );
}
