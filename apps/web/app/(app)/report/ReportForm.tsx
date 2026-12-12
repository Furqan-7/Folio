"use client";
import { REPORT_REASONS, type ReportReason } from "@folio/shared";
import Link from "next/link";
import { useEffect, useId, useState, type FormEvent } from "react";
import { Field, FormAlert, SubmitButton } from "../../components/forms/Fields";
import { inputBase, inputClass } from "../../components/forms/styles";
import { api } from "../../lib/client";

interface Pick {
  slug: string;
  title: string;
  author: string;
}

/** Finds a book by title as you type, from the public library. */
function BookPicker({ value, onChange, error }: { value: Pick | null; onChange: (b: Pick | null) => void; error?: string }) {
  const id = useId();
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<Pick[]>([]);
  useEffect(() => {
    if (value || q.trim().length < 2) return setHits([]);
    const t = setTimeout(async () => {
      const res = await fetch(`/api/books?q=${encodeURIComponent(q.trim())}&limit=6`).then((r) => (r.ok ? r.json() : null)).catch(() => null);
      setHits(((res?.books ?? []) as { slug: string; title: string; author: string | { name: string } }[]).map((b) => ({ slug: b.slug, title: b.title, author: typeof b.author === "string" ? b.author : b.author.name })));
    }, 200);
    return () => clearTimeout(t);
  }, [q, value]);

  if (value) {
    return (
      <div>
        <p className="mb-2 text-[12.5px] font-medium text-[#d6d6d6]">Book</p>
        <div className="flex items-center justify-between gap-3 rounded-[7px] border border-[#2b2b2b] bg-[#141414] px-3 py-2.5">
          <span className="min-w-0 truncate text-[13.5px] text-white">
            {value.title} <span className="text-[#8a8a8a]">by {value.author}</span>
          </span>
          <button type="button" onClick={() => onChange(null)} className="shrink-0 text-[12px] text-[#8a8a8a] hover:text-white">
            Change
          </button>
        </div>
      </div>
    );
  }
  return (
    <div className="relative">
      <label htmlFor={id} className="mb-2 block text-[12.5px] font-medium text-[#d6d6d6]">
        Book
      </label>
      <input id={id} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by title" className={inputClass} aria-invalid={error ? true : undefined} autoComplete="off" />
      {hits.length > 0 && (
        <ul className="absolute z-10 mt-1 w-full overflow-hidden rounded-[7px] border border-[#2b2b2b] bg-[#161616] shadow-[0_20px_60px_-20px_rgba(0,0,0,0.8)]">
          {hits.map((h) => (
            <li key={h.slug}>
              <button type="button" onClick={() => onChange(h)} className="block w-full px-3 py-2 text-left text-[13px] text-white hover:bg-[#1f1f1f]">
                {h.title} <span className="text-[#8a8a8a]">by {h.author}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {error && <p className="mt-1.5 text-[12px] text-[#e3a9a9]">{error}</p>}
    </div>
  );
}

export function ReportForm({ book: initial, signedIn }: { book: Pick | null; signedIn: boolean }) {
  const reasonId = useId();
  const detailsId = useId();
  const [book, setBook] = useState<Pick | null>(initial);
  const [reason, setReason] = useState<ReportReason>("copyright");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [done, setDone] = useState<string | null>(null);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!book) return setFields({ book: "Choose the book you're reporting." });
    const data = new FormData(e.currentTarget);
    setBusy(true);
    setError(null);
    const res = await api<{ book: string }>("/reports", {
      body: { book: book.slug, reason, details: String(data.get("details") ?? ""), contactEmail: String(data.get("contactEmail") ?? "") },
    });
    setBusy(false);
    if (!res.ok) {
      setFields(res.fields);
      return setError(res.error);
    }
    setDone(res.data.book);
  }

  if (done) {
    return (
      <div className="rounded-[10px] border border-[#232323] bg-[#141414] p-6">
        <p className="text-[15px] font-medium text-white">Thank you. We&apos;ve got your report about “{done}”.</p>
        <p className="mt-2 text-[13px] leading-5 text-[#8a8a8a]">
          Someone on our team will look at it. Copyright reports come first, and we take a book down while we look into a credible claim.
          {signedIn ? " We'll email you when it's settled." : " We'll reply to the address you gave."}
        </p>
        <Link href="/library" className="mt-4 inline-block text-[13px] text-[#d6d6d6] underline decoration-[#444] underline-offset-[3px] hover:text-white">
          Back to the library
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-6" noValidate>
      <BookPicker value={book} onChange={setBook} error={fields.book} />
      <div>
        <label htmlFor={reasonId} className="mb-2 block text-[12.5px] font-medium text-[#d6d6d6]">
          What&apos;s wrong
        </label>
        <select id={reasonId} value={reason} onChange={(e) => setReason(e.target.value as ReportReason)} className={inputClass}>
          {Object.entries(REPORT_REASONS).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor={detailsId} className="mb-2 block text-[12.5px] font-medium text-[#d6d6d6]">
          Details
        </label>
        <textarea
          id={detailsId}
          name="details"
          rows={6}
          maxLength={5000}
          aria-invalid={fields.details ? true : undefined}
          className={`w-full py-2.5 leading-[21px] ${inputBase}`}
          placeholder={
            reason === "copyright"
              ? "Who holds the rights, how you're connected to them, and why this copy isn't allowed. Links help."
              : "What you found, and where (chapter or a quote)."
          }
        />
        {fields.details && <p className="mt-1.5 text-[12px] text-[#e3a9a9]">{fields.details}</p>}
      </div>
      <Field
        label={signedIn ? "Reply to a different email (optional)" : "Your email"}
        name="contactEmail"
        type="email"
        autoComplete="email"
        error={fields.contactEmail}
        hint={signedIn ? "Otherwise we reply to your account's address." : "So we can tell you what we did."}
      />
      {error && <FormAlert>{error}</FormAlert>}
      <div className="max-w-[220px]">
        <SubmitButton busy={busy}>Send report</SubmitButton>
      </div>
    </form>
  );
}
