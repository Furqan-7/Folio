"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { api } from "../../lib/client";
import { SHELF_LABEL, type Shelf } from "../../lib/library";

const ORDER: Shelf[] = ["want", "reading", "finished", "abandoned"];

/** Put a book on a shelf, move it, or take it off. Signed-out readers are sent to sign in. */
export function ShelfControl({ bookId, slug, shelf, signedIn }: { bookId: string; slug: string; shelf: Shelf | null; signedIn: boolean }) {
  const router = useRouter();
  const [current, setCurrent] = useState(shelf);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);

  async function choose(next: Shelf | null) {
    if (!signedIn) {
      router.push(`/signin?next=${encodeURIComponent(`/books/${slug}`)}`);
      return;
    }
    setBusy(true);
    setError(null);
    const res = next ? await api(`/me/books/${bookId}`, { method: "PUT", body: { shelf: next } }) : await api(`/me/books/${bookId}`, { method: "DELETE" });
    setBusy(false);
    setOpen(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setCurrent(next);
    router.refresh();
  }

  return (
    <div ref={box} className="relative">
      <button
        type="button"
        disabled={busy}
        onClick={() => (signedIn ? setOpen((o) => !o) : choose("want"))}
        aria-expanded={open}
        className="flex h-[36px] items-center gap-2 rounded-[7px] border border-[#2b2b2b] bg-[#1d1d1d] px-[14px] text-[11.5px] font-semibold tracking-[-0.01em] text-[#ededed] shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] transition-colors hover:bg-[#252525] disabled:opacity-60"
      >
        {current ? SHELF_LABEL[current] : "Add to shelf"}
        <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden>
          <path d="M2 3.5 5 6.5 8 3.5" stroke="currentColor" strokeWidth="1.3" fill="none" strokeLinecap="round" />
        </svg>
      </button>
      {open && (
        <div className="absolute left-0 top-[42px] z-30 w-[200px] rounded-[9px] border border-[#2a2a2a] bg-[#161616] p-1 shadow-[0_20px_50px_-10px_rgba(0,0,0,0.9)]">
          {ORDER.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => choose(s)}
              className={`flex w-full items-center justify-between rounded-[6px] px-3 py-2 text-left text-[12.5px] hover:bg-[#222] ${s === current ? "text-white" : "text-[#bcbcbc]"}`}
            >
              {SHELF_LABEL[s]}
              {s === current && <span className="size-[6px] rounded-full bg-white" />}
            </button>
          ))}
          {current && (
            <button type="button" onClick={() => choose(null)} className="mt-1 w-full border-t border-[#222] px-3 py-2 text-left text-[12.5px] text-[#8a8a8a] hover:text-white">
              Remove from my books
            </button>
          )}
        </div>
      )}
      {error && <p className="absolute top-[42px] w-[260px] text-[12px] text-[#e5a3a3]">{error}</p>}
    </div>
  );
}
