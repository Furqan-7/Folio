"use client";
import { fieldErrors, importRequestSchema } from "@folio/shared";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { btn } from "../../components/site/ui";
import { Field, FormAlert } from "../../components/forms/Fields";
import { api } from "../../lib/client";
import { PdfUpload } from "./PdfUpload";

type Source = "standard_ebooks" | "gutenberg" | "pdf";

export function ImportForm() {
  const router = useRouter();
  const [source, setSource] = useState<Source>("standard_ebooks");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{
    tone: "ok" | "error";
    text: string;
    bookId?: string;
  } | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    if (source === "pdf") return;
    const input =
      source === "gutenberg"
        ? { source, id: f.get("id") }
        : { source, url: f.get("url") };
    const parsed = importRequestSchema.safeParse(input);
    if (!parsed.success) return setFields(fieldErrors(parsed.error));
    setBusy(true);
    setFields({});
    setMsg(null);
    const res = await api<{ import: { id: string } }>("/admin/imports", {
      body: parsed.data,
    });
    setBusy(false);
    if (!res.ok)
      return setMsg({
        tone: "error",
        text: res.error,
        bookId: res.fields.bookId,
      });
    setMsg({ tone: "ok", text: "Queued. The worker picks it up in a moment." });
    (e.target as HTMLFormElement).reset();
    router.refresh();
  }

  const tabs = (
    <div className="mb-5 flex gap-1.5" role="radiogroup" aria-label="Source">
      {(
        [
          ["standard_ebooks", "Standard Ebooks"],
          ["gutenberg", "Project Gutenberg"],
          ["pdf", "PDF files"],
        ] as const
      ).map(([value, label]) => (
        <button
          key={value}
          type="button"
          role="radio"
          aria-checked={source === value}
          onClick={() => {
            setSource(value);
            setFields({});
            setMsg(null);
          }}
          className={`rounded-full border px-3 py-1 text-[12px] transition-colors ${source === value ? "border-[#e8e8e8] text-white" : "border-[#2b2b2b] text-[#8a8a8a] hover:text-white"}`}
        >
          {label}
        </button>
      ))}
    </div>
  );

  if (source === "pdf") {
    return (
      <div>
        {tabs}
        <PdfUpload />
      </div>
    );
  }

  return (
    <form
      onSubmit={onSubmit}
      noValidate
      className="max-w-[640px] rounded-[10px] border border-[#232323] bg-[#141414] p-5"
    >
      {tabs}
      {source === "standard_ebooks" ? (
        <Field
          key="url"
          label="Book page"
          name="url"
          type="url"
          placeholder="https://standardebooks.org/ebooks/jane-austen/pride-and-prejudice"
          hint="The book's page on standardebooks.org. CC0: free to use."
          error={fields.url}
        />
      ) : (
        <Field
          key="id"
          label="Ebook number"
          name="id"
          inputMode="numeric"
          placeholder="1342"
          hint="The number in gutenberg.org/ebooks/1342. Fetched from the mirror, never the main site."
          error={fields.id}
        />
      )}
      <div className="mt-5 flex flex-wrap items-center gap-4">
        <button type="submit" className={btn.primary} disabled={busy}>
          {busy ? "Queuing…" : "Import"}
        </button>
        {msg && (
          <div className="min-w-0 flex-1">
            <FormAlert tone={msg.tone}>
              {msg.text}{" "}
              {msg.bookId && (
                <Link
                  href={`/admin/books/${msg.bookId}`}
                  className="underline underline-offset-[3px]"
                >
                  Open it
                </Link>
              )}
            </FormAlert>
          </div>
        )}
      </div>
    </form>
  );
}

export function RetryButton({
  id,
  path = `/admin/imports/${id}/retry`,
}: {
  id: string;
  path?: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <span className="inline-flex items-center gap-2">
      {error && (
        <span className="font-mono text-[11px] text-[#d58a8a]">{error}</span>
      )}
      <button
        type="button"
        disabled={busy}
        className={`${btn.secondary} h-[28px] px-2.5 text-[11px]`}
        onClick={async () => {
          setBusy(true);
          const res = await api(path);
          setBusy(false);
          if (!res.ok) return setError(res.error);
          router.refresh();
        }}
      >
        {busy ? "…" : "Retry"}
      </button>
    </span>
  );
}

/** Re-renders the page every few seconds while an import is queued or running. */
export function AutoRefresh({ every = 3000 }: { every?: number }) {
  const router = useRouter();
  useEffect(() => {
    const t = setInterval(() => router.refresh(), every);
    return () => clearInterval(t);
  }, [router, every]);
  return null;
}
