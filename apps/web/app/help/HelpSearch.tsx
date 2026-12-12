"use client";
import Link from "next/link";
import { useState } from "react";
import { inputClass } from "../components/forms/styles";

export interface HelpEntry {
  slug: string;
  title: string;
  summary: string;
  category: string;
}

/** Filters the guides by title and summary as you type. */
export function HelpSearch({ entries }: { entries: HelpEntry[] }) {
  const [q, setQ] = useState("");
  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const hits = words.length ? entries.filter((e) => words.every((w) => `${e.title} ${e.summary} ${e.category}`.toLowerCase().includes(w))) : [];
  return (
    <div className="mt-8 max-w-[540px]">
      <label htmlFor="help-q" className="sr-only">
        Search the help center
      </label>
      <input id="help-q" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search guides, e.g. streak, offline, cancel" className={inputClass} autoComplete="off" />
      {words.length > 0 && (
        <div className="mt-3 rounded-[10px] border border-[#232323] bg-[#141414]" aria-live="polite">
          {hits.length ? (
            <ul>
              {hits.map((h, i) => (
                <li key={h.slug} className={i ? "border-t border-[#1f1f1f]" : ""}>
                  <Link href={`/help/${h.slug}`} className="block px-4 py-3 hover:bg-[#191919]">
                    <span className="block text-[14px] font-medium tracking-[-0.01em] text-white">{h.title}</span>
                    <span className="mt-0.5 block text-[12.5px] leading-5 text-[#8a8a8a]">{h.summary}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="px-4 py-3 text-[13px] text-[#8a8a8a]">
              No guide matches that.{" "}
              <Link href="/contact?topic=help" className="text-[#e8e8e8] underline decoration-[#444] underline-offset-[3px] hover:text-white">
                Ask us instead
              </Link>
              .
            </p>
          )}
        </div>
      )}
    </div>
  );
}
