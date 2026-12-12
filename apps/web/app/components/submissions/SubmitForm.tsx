"use client";
import { OPEN_LICENSES, SUBMISSION_LICENSES, SUBMISSION_LIMITS } from "@folio/shared";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { api } from "../../lib/client";
import type { Genre } from "../../lib/library";
import { fileSize, LANGUAGES, type MySubmission } from "../../lib/submissions";
import { Field, FormAlert, SubmitButton } from "../forms/Fields";
import { inputBase, inputClass } from "../forms/styles";
import { btn } from "../site/ui";

type RightsType = "author" | "public_domain" | "open_license";

const RIGHTS: { type: RightsType; title: string; body: string }[] = [
  { type: "author", title: "I am the author", body: "You wrote it and own the rights. You give Folio permission to share it." },
  { type: "public_domain", title: "This book is public domain", body: "Out of copyright in both India and the US. Give the dates so we can check." },
  { type: "open_license", title: "This book has an open license", body: "Released under Creative Commons by its rights holder." },
];

function Label({ children, htmlFor, hint }: { children: ReactNode; htmlFor?: string; hint?: string }) {
  return (
    <div className="mb-2 flex items-baseline justify-between gap-3">
      <label htmlFor={htmlFor} className="text-[12.5px] font-medium tracking-[-0.01em] text-[#d6d6d6]">
        {children}
      </label>
      {hint && <span className="font-mono text-[10.5px] text-[#666]">{hint}</span>}
    </div>
  );
}

function FileButton({
  label,
  accept,
  file,
  existing,
  error,
  onChange,
}: {
  label: string;
  accept: string;
  file: File | null;
  existing?: string;
  error?: string;
  onChange: (f: File | null) => void;
}) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <div>
      <div
        className={`flex min-h-[64px] items-center justify-between gap-4 rounded-[10px] border border-dashed px-4 py-3 ${
          error ? "border-[#8a4a4a]" : "border-[#2b2b2b]"
        } bg-[#121212]`}
      >
        <div className="min-w-0">
          <p className="truncate text-[13px] text-white">{file ? file.name : (existing ?? "No file chosen")}</p>
          <p className="mt-0.5 font-mono text-[10.5px] text-[#666]">{file ? fileSize(file.size) : label}</p>
        </div>
        <div className="flex shrink-0 gap-2">
          {file && (
            <button type="button" className={btn.text} onClick={() => onChange(null)}>
              Remove
            </button>
          )}
          <button type="button" className={btn.secondary} onClick={() => ref.current?.click()}>
            {file || existing ? "Change" : "Choose file"}
          </button>
        </div>
        <input
          ref={ref}
          type="file"
          accept={accept}
          className="hidden"
          aria-label={label}
          onChange={(e) => {
            onChange(e.target.files?.[0] ?? null);
            e.target.value = "";
          }}
        />
      </div>
      {error && <p className="mt-1.5 text-[12px] text-[#e3a9a9]">{error}</p>}
    </div>
  );
}

/** The submission form. With `existing` it edits a submission we asked changes for. */
export function SubmitForm({ genres, existing }: { genres: Genre[]; existing?: MySubmission }) {
  const router = useRouter();
  const ids = { lang: useId(), desc: useId(), license: useId() };
  const prevRights = (existing?.rightsDetails ?? {}) as Record<string, string | number | undefined>;
  const [file, setFile] = useState<File | null>(null);
  const [cover, setCover] = useState<File | null>(null);
  const [genreIds, setGenreIds] = useState<number[]>(existing?.genreIds ?? []);
  const [rights, setRights] = useState<RightsType>(existing?.rightsType ?? "public_domain");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});

  const f = (k: string) => fields[k] ?? fields[`rights.${k}`];

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const local: Record<string, string> = {};
    if (!existing && !file) local.file = "Choose an EPUB or PDF file.";
    if (file && file.size > SUBMISSION_LIMITS.maxFileBytes) local.file = "This file is larger than 50 MB.";
    if (cover && cover.size > SUBMISSION_LIMITS.maxCoverBytes) local.cover = "The cover must be 5 MB or smaller.";
    if (Object.keys(local).length) {
      setFields(local);
      setError("Check the highlighted fields.");
      return;
    }
    const str = (k: string) => String(data.get(k) ?? "").trim();
    const details = {
      title: str("title"),
      author: str("author"),
      language: str("language") || "en",
      genreIds,
      description: str("description"),
      isbn: str("isbn"),
      rights:
        rights === "author"
          ? { type: "author" }
          : rights === "public_domain"
            ? {
                type: "public_domain",
                publicationYear: str("publicationYear"),
                authorDeathYear: str("authorDeathYear"),
                translatorName: str("translatorName"),
                translatorDeathYear: str("translatorDeathYear") || undefined,
              }
            : { type: "open_license", license: str("license"), licenseUrl: str("licenseUrl") },
      confirm: data.get("confirm") === "on",
    };
    const body = new FormData();
    body.append("details", JSON.stringify(details));
    if (file) body.append("file", file);
    if (cover) body.append("cover", cover);
    setBusy(true);
    setError(null);
    setFields({});
    const res = existing
      ? await api<{ submission: { id: string } }>(`/me/submissions/${existing.id}`, { method: "PUT", body })
      : await api<{ submission: { id: string } }>("/submissions", { body });
    setBusy(false);
    if (!res.ok) {
      setFields(res.fields);
      setError(res.status === 413 ? "A file is too large." : res.error);
      return;
    }
    router.push(`/submissions/${res.data.submission.id}?sent=1`);
    router.refresh();
  }

  const toggleGenre = (id: number) =>
    setGenreIds((g) => (g.includes(id) ? g.filter((x) => x !== id) : g.length >= 3 ? g : [...g, id]));

  return (
    <form onSubmit={submit} className="space-y-10" noValidate>
      <section className="space-y-5">
        <h2 className="font-mono text-[11px] text-[#666]">The book</h2>
        <div>
          <Label hint="EPUB or PDF · up to 50 MB">Book file</Label>
          <FileButton
            label="EPUB or PDF, up to 50 MB"
            accept=".epub,.pdf,application/epub+zip,application/pdf"
            file={file}
            existing={existing ? `Keep ${existing.fileName ?? `the ${existing.fileType.toUpperCase()} you sent`}` : undefined}
            error={f("file")}
            onChange={setFile}
          />
          <p className="mt-2 text-[12px] leading-5 text-[#666]">EPUB keeps chapters and formatting best. From a PDF we take the text only; scans of pages can&apos;t be used.</p>
        </div>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Title" name="title" required maxLength={300} defaultValue={existing?.title} error={f("title")} />
          <Field label="Author" name="author" required maxLength={200} defaultValue={existing?.author} error={f("author")} />
        </div>
        <div className="grid gap-5 sm:grid-cols-2">
          <div>
            <Label htmlFor={ids.lang}>Language</Label>
            <select id={ids.lang} name="language" defaultValue={existing?.language ?? "en"} className={inputClass}>
              {LANGUAGES.map(([code, name]) => (
                <option key={code} value={code}>
                  {name}
                </option>
              ))}
            </select>
          </div>
          <Field label="ISBN (optional)" name="isbn" inputMode="numeric" maxLength={20} defaultValue={existing?.isbn ?? ""} hint="If the book has one. We look it up in Open Library." error={f("isbn")} />
        </div>
        <div>
          <Label hint={`${genreIds.length} of 3`}>Genres</Label>
          <div className="flex flex-wrap gap-2">
            {genres.map((g) => {
              const on = genreIds.includes(g.id);
              return (
                <button
                  key={g.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => toggleGenre(g.id)}
                  disabled={!on && genreIds.length >= 3}
                  className={`rounded-full border px-3 py-[5px] text-[12px] transition-colors disabled:opacity-40 ${
                    on ? "border-[#e8e8e8] bg-[#e8e8e8] text-[#111]" : "border-[#2b2b2b] text-[#bcbcbc] hover:border-[#444] hover:text-white"
                  }`}
                >
                  {g.name}
                </button>
              );
            })}
          </div>
        </div>
        <div>
          <Label htmlFor={ids.desc} hint="Optional">
            Description
          </Label>
          <textarea
            id={ids.desc}
            name="description"
            rows={4}
            maxLength={4000}
            defaultValue={existing?.description ?? ""}
            className={`w-full py-2.5 leading-[21px] ${inputBase}`}
            placeholder="A few sentences about the book, in your own words."
          />
        </div>
        <div>
          <Label hint="Optional · JPEG, PNG or WebP">Cover</Label>
          <FileButton
            label="JPEG, PNG or WebP, up to 5 MB"
            accept="image/jpeg,image/png,image/webp"
            file={cover}
            existing={existing?.hasCover ? "Keep the cover you sent" : undefined}
            error={f("cover")}
            onChange={setCover}
          />
          <p className="mt-2 text-[12px] leading-5 text-[#666]">Only a cover you have the right to share. Without one we use the EPUB&apos;s, or set the title in type.</p>
        </div>
      </section>

      <section className="space-y-5">
        <div>
          <h2 className="font-mono text-[11px] text-[#666]">Rights</h2>
          <p className="mt-2 text-[13px] leading-5 text-[#8a8a8a]">
            Folio only hosts books it may legally share. Read the{" "}
            <Link href="/legal/submission-guidelines" className="text-[#d6d6d6] underline decoration-[#444] underline-offset-[3px] hover:text-white">
              submission guidelines
            </Link>{" "}
            first.
          </p>
        </div>
        <fieldset>
          <legend className="sr-only">Rights declaration</legend>
          <div className="grid gap-3 sm:grid-cols-3">
            {RIGHTS.map((r) => (
              <label
                key={r.type}
                className={`cursor-pointer rounded-[10px] border p-4 transition-colors ${
                  rights === r.type ? "border-[#8a8a8a] bg-[#1a1a1a]" : "border-[#232323] bg-[#141414] hover:border-[#333]"
                }`}
              >
                <input type="radio" name="rightsType" value={r.type} checked={rights === r.type} onChange={() => setRights(r.type)} className="sr-only" />
                <span className="flex items-center gap-2 text-[13px] font-medium text-white">
                  <span aria-hidden className={`size-[10px] rounded-full border ${rights === r.type ? "border-white bg-white" : "border-[#555]"}`} />
                  {r.title}
                </span>
                <span className="mt-1.5 block text-[12px] leading-[18px] text-[#8a8a8a]">{r.body}</span>
              </label>
            ))}
          </div>
        </fieldset>

        {rights === "public_domain" && (
          <div className="space-y-5 rounded-[10px] border border-[#232323] bg-[#141414] p-5">
            <div className="grid gap-5 sm:grid-cols-2">
              <Field label="First published (year)" name="publicationYear" inputMode="numeric" maxLength={4} defaultValue={prevRights.publicationYear as string} error={f("publicationYear")} hint="US rule: 1930 or earlier in 2026." />
              <Field label="Author died (year)" name="authorDeathYear" inputMode="numeric" maxLength={4} defaultValue={prevRights.authorDeathYear as string} error={f("authorDeathYear")} hint="India rule: 1965 or earlier in 2026." />
            </div>
            <div className="grid gap-5 sm:grid-cols-2">
              <Field label="Translator (if translated)" name="translatorName" maxLength={200} defaultValue={prevRights.translatorName as string} error={f("translatorName")} hint="Translators hold their own copyright." />
              <Field label="Translator died (year)" name="translatorDeathYear" inputMode="numeric" maxLength={4} defaultValue={prevRights.translatorDeathYear as string} error={f("translatorDeathYear")} />
            </div>
          </div>
        )}
        {rights === "open_license" && (
          <div className="grid gap-5 rounded-[10px] border border-[#232323] bg-[#141414] p-5 sm:grid-cols-2">
            <div>
              <Label htmlFor={ids.license}>License</Label>
              <select id={ids.license} name="license" defaultValue={(prevRights.license as string) ?? "CC-BY-4.0"} className={inputClass}>
                {SUBMISSION_LICENSES.map((l) => (
                  <option key={l} value={l}>
                    {OPEN_LICENSES[l].name}
                  </option>
                ))}
              </select>
              <p className="mt-2 text-[12px] leading-5 text-[#666]">Non-commercial licenses can&apos;t be accepted: Premium is paid.</p>
            </div>
            <Field label="Where the license is stated" name="licenseUrl" type="url" placeholder="https://" defaultValue={prevRights.licenseUrl as string} error={f("licenseUrl")} hint="A page showing this book under that license." />
          </div>
        )}
        {rights === "author" && (
          <p className="rounded-[10px] border border-[#232323] bg-[#141414] p-5 text-[12.5px] leading-5 text-[#8a8a8a]">
            We may write to you to confirm you&apos;re the author before the book goes live. You keep your copyright; you can ask us to remove the book at any time.
          </p>
        )}

        <label className="flex items-start gap-3 text-[13px] leading-5 text-[#d6d6d6]">
          <input type="checkbox" name="confirm" defaultChecked={!!existing} className="mt-[3px] size-4 accent-white" />
          <span>
            I confirm I have the right to share this book, and that what I&apos;ve said about its rights is true. Sharing a book I don&apos;t have the
            right to can close my account.
            {f("confirm") && <span className="mt-1 block text-[12px] text-[#e3a9a9]">{f("confirm")}</span>}
          </span>
        </label>
      </section>

      {error && <FormAlert>{error}</FormAlert>}
      <div className="max-w-[260px]">
        <SubmitButton busy={busy}>{existing ? "Send the changes" : "Submit for review"}</SubmitButton>
      </div>
    </form>
  );
}
