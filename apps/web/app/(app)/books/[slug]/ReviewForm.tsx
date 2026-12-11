"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { FormAlert } from "../../../components/forms/Fields";
import { inputBase } from "../../../components/forms/styles";
import { btn } from "../../../components/site/ui";
import { api } from "../../../lib/client";
import type { Review } from "../../../lib/library";

export function ReviewForm({ bookId, mine }: { bookId: string; mine: Review | null }) {
  const router = useRouter();
  const [rating, setRating] = useState(mine?.rating ?? 0);
  const [hover, setHover] = useState(0);
  const [text, setText] = useState(mine?.text ?? "");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: "ok" | "error"; text: string } | null>(null);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!rating) return setMsg({ tone: "error", text: "Choose a rating from 1 to 5 stars." });
    setBusy(true);
    const res = await api(`/books/${bookId}/review`, { method: "PUT", body: { rating, text: text.trim() || null } });
    setBusy(false);
    if (!res.ok) return setMsg({ tone: "error", text: res.fields.text ?? res.error });
    setMsg({ tone: "ok", text: "Saved." });
    router.refresh();
  }

  async function remove() {
    setBusy(true);
    const res = await api(`/books/${bookId}/review`, { method: "DELETE" });
    setBusy(false);
    if (!res.ok) return setMsg({ tone: "error", text: res.error });
    setRating(0);
    setText("");
    setMsg({ tone: "ok", text: "Your review is deleted." });
    router.refresh();
  }

  const shown = hover || rating;
  return (
    <form onSubmit={save} className="rounded-[10px] border border-[#232323] bg-[#141414] p-5">
      <p className="text-[13.5px] font-medium text-white">{mine ? "Your review" : "Rate this book"}</p>
      <div className="mt-3 flex items-center gap-1" onMouseLeave={() => setHover(0)} role="radiogroup" aria-label="Rating">
        {[1, 2, 3, 4, 5].map((i) => (
          <button
            key={i}
            type="button"
            role="radio"
            aria-checked={rating === i}
            aria-label={`${i} star${i > 1 ? "s" : ""}`}
            onMouseEnter={() => setHover(i)}
            onClick={() => setRating(i)}
            className="p-0.5"
          >
            <svg width="22" height="22" viewBox="0 0 10 10" aria-hidden>
              <path
                d="M5 .8l1.25 2.6 2.85.38-2.08 1.97.52 2.83L5 7.22 2.46 8.58l.52-2.83L.9 3.78l2.85-.38z"
                fill={shown >= i ? "#e8e8e8" : "none"}
                stroke={shown >= i ? "#e8e8e8" : "#4a4a4a"}
                strokeWidth=".6"
              />
            </svg>
          </button>
        ))}
        <span className="ml-2 font-mono text-[11px] text-[#666]">{shown ? `${shown} of 5` : ""}</span>
      </div>
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        maxLength={5000}
        rows={3}
        placeholder="What did you think? (optional)"
        aria-label="Review"
        className={`mt-4 w-full resize-y py-2.5 leading-5 ${inputBase}`}
      />
      {msg && (
        <div className="mt-3">
          <FormAlert tone={msg.tone}>{msg.text}</FormAlert>
        </div>
      )}
      <div className="mt-4 flex items-center gap-3">
        <button type="submit" disabled={busy} className={btn.primary}>
          {busy ? "Saving…" : mine ? "Update review" : "Post review"}
        </button>
        {mine && (
          <button type="button" disabled={busy} onClick={remove} className={btn.text}>
            Delete
          </button>
        )}
      </div>
    </form>
  );
}
