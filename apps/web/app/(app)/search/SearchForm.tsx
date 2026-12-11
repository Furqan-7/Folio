"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { inputBase } from "../../components/forms/styles";

export function SearchBox({ autoFocus = false }: { autoFocus?: boolean }) {
  const router = useRouter();
  const params = useSearchParams();
  const [q, setQ] = useState(params.get("q") ?? "");
  return (
    <form
      role="search"
      onSubmit={(e) => {
        e.preventDefault();
        const next = new URLSearchParams(params.toString());
        if (q.trim()) next.set("q", q.trim());
        else next.delete("q");
        next.delete("page");
        router.push(`/search?${next.toString()}`);
      }}
      className="relative"
    >
      <svg className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#666]" width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden>
        <circle cx="7" cy="7" r="4.8" stroke="currentColor" strokeWidth="1.4" />
        <path d="m10.6 10.6 3.4 3.4" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
      </svg>
      <input
        type="search"
        name="q"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        autoFocus={autoFocus}
        maxLength={100}
        placeholder="Title, author, translator or subject"
        aria-label="Search the library"
        className={`h-[40px] w-full pl-9 ${inputBase}`}
      />
    </form>
  );
}

/** A select that applies itself: changing it updates the URL. */
export function FilterSelect({ name, label, options }: { name: string; label: string; options: { value: string; label: string }[] }) {
  const router = useRouter();
  const params = useSearchParams();
  return (
    <label className="flex min-w-0 flex-col gap-1.5">
      <span className="font-mono text-[10.5px] text-[#666]">{label}</span>
      <span className="relative block">
        <select
          value={params.get(name) ?? ""}
          onChange={(e) => {
            const next = new URLSearchParams(params.toString());
            if (e.target.value) next.set(name, e.target.value);
            else next.delete(name);
            next.delete("page");
            router.push(`?${next.toString()}`);
          }}
          className={`h-[36px] w-full appearance-none pr-8 ${inputBase}`}
        >
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
        <svg className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[#888]" width="10" height="10" viewBox="0 0 10 10" aria-hidden>
          <path d="M2 3.5 5 6.5 8 3.5" stroke="currentColor" strokeWidth="1.3" fill="none" strokeLinecap="round" />
        </svg>
      </span>
    </label>
  );
}
