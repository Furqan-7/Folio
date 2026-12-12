import type { ReactNode } from "react";
import { Nav } from "./Nav";
import { Footer } from "./cta/Footer";
import { container } from "./ui";

/** The frame for public pages (About, Help, Contact…): the landing nav and footer around a container. */
export function PageShell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen overflow-x-clip">
      <Nav />
      <main className={`${container} pt-16 lg:pt-24`}>{children}</main>
      <Footer />
    </div>
  );
}

/** A page's opening: mono eyebrow, two-tone display heading, lead. */
export function PageHero({ eyebrow, title, sub, lead, children }: { eyebrow: string; title: string; sub: string; lead?: ReactNode; children?: ReactNode }) {
  return (
    <header className="max-w-[640px]">
      <p className="font-mono text-[11px] text-[#666]">{eyebrow}</p>
      <h1 className="mt-4 text-[clamp(32px,3.2vw,46px)] font-medium leading-[1.04] tracking-[-0.045em]">
        <span className="block text-white">{title}</span>
        <span className="block text-[#a9a9a9]">{sub}</span>
      </h1>
      {lead && <p className="mt-6 max-w-[540px] text-[15px] leading-[23px] tracking-[-0.01em] text-[#bcbcbc]">{lead}</p>}
      {children}
    </header>
  );
}

/** A two-column band: heading on the left, content on the right, divided from the band above by a hairline. */
export function Band({ title, sub, children, id }: { title: string; sub: string; children: ReactNode; id?: string }) {
  return (
    <section id={id} className="mt-[120px] grid scroll-mt-[80px] gap-10 border-t border-[#191919] pt-12 md:grid-cols-[minmax(0,320px)_minmax(0,1fr)] md:gap-16">
      <h2 className="text-[26px] font-medium leading-[32px] tracking-[-0.04em]">
        <span className="block text-white">{title}</span>
        <span className="block text-[#a9a9a9]">{sub}</span>
      </h2>
      <div className="min-w-0">{children}</div>
    </section>
  );
}
