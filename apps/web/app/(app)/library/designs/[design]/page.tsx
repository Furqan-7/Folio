import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { LibraryView, type LibraryDesign } from "../../LibraryView";

export const metadata: Metadata = { title: "Library designs" };

const DESIGNS: Record<LibraryDesign, string> = {
  1: "The reading room",
  2: "Thick and thin",
  3: "Spin the shelf",
};

/** Preview pages for the three library showcase designs, so they can be compared before one is chosen. */
export default async function LibraryDesignPage({ params }: { params: Promise<{ design: string }> }) {
  const n = Number((await params).design) as LibraryDesign;
  if (!(n in DESIGNS)) notFound();
  return (
    <div>
      <nav aria-label="Library designs" className="mb-6 flex flex-wrap items-center gap-2">
        <span className="mr-2 font-mono text-[10.5px] uppercase tracking-[0.12em] text-[#6f6f6f]">Design preview</span>
        {(Object.keys(DESIGNS) as unknown as LibraryDesign[]).map((k) => (
          <Link
            key={k}
            href={`/library/designs/${k}`}
            aria-current={Number(k) === n ? "page" : undefined}
            className={`rounded-full border px-3 py-1.5 text-[12px] transition-colors ${
              Number(k) === n ? "border-white bg-white text-[#0f0f0f]" : "border-[#2b2b2b] text-[#bcbcbc] hover:border-[#4a4a4a] hover:text-white"
            }`}
          >
            {k}. {DESIGNS[k]}
          </Link>
        ))}
      </nav>
      <LibraryView design={n} />
    </div>
  );
}
