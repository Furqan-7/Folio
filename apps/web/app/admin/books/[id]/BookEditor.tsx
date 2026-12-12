"use client";
import { useState, type FormEvent, type ReactNode } from "react";
import { btn } from "../../../components/site/ui";
import { Field, FormAlert } from "../../../components/forms/Fields";
import { inputBase } from "../../../components/forms/styles";
import { api } from "../../../lib/client";
import type { BookDetail, Genre } from "../../types";
import { AiPanel } from "./AiPanel";
import { AudioPanel } from "./AudioPanel";
import { PageHead, Panel, SOURCE_LABEL, StatusPill, when } from "../../ui";

type Msg = { tone: "ok" | "error"; text: string } | null;

const toYear = (v: FormDataEntryValue | null) => {
  const s = String(v ?? "").trim();
  return s === "" ? null : Number(s);
};
const toText = (v: FormDataEntryValue | null) => {
  const s = String(v ?? "").trim();
  return s === "" ? null : s;
};

export function BookEditor({ initial, genres }: { initial: BookDetail; genres: Genre[] }) {
  const [detail, setDetail] = useState(initial);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<Msg>(null);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [takedown, setTakedown] = useState(false);
  const { book, author, chapters } = detail;
  const rc = book.rightsCheck;

  async function run(label: string, path: string, body?: unknown, ok?: string, method = "POST") {
    setBusy(label);
    setMsg(null);
    setFields({});
    const res = await api<BookDetail>(path, { method, body });
    setBusy(null);
    if (!res.ok) {
      setFields(res.fields);
      setMsg({ tone: "error", text: res.error });
      return false;
    }
    setDetail(res.data);
    if (ok) setMsg({ tone: "ok", text: ok });
    return true;
  }

  async function saveBook(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    await run(
      "book",
      `/admin/books/${book.id}`,
      {
        title: String(f.get("title") ?? "").trim(),
        subtitle: toText(f.get("subtitle")),
        description: toText(f.get("description")),
        language: String(f.get("language") ?? "").trim(),
        publicationYear: toYear(f.get("publicationYear")),
        translatorName: toText(f.get("translatorName")),
        translatorDeathYear: toYear(f.get("translatorDeathYear")),
        rightsNotes: toText(f.get("rightsNotes")),
        genreIds: f.getAll("genreIds").map(Number),
      },
      "Saved. The rights check ran again.",
      "PATCH",
    );
  }

  async function saveAuthor(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy("author");
    setMsg(null);
    setFields({});
    const res = await api(`/admin/authors/${author.id}`, {
      method: "PATCH",
      body: {
        name: String(f.get("name") ?? "").trim(),
        birthYear: toYear(f.get("birthYear")),
        deathYear: toYear(f.get("deathYear")),
        bio: toText(f.get("bio")),
      },
    });
    if (!res.ok) {
      setBusy(null);
      setFields(Object.fromEntries(Object.entries(res.fields).map(([k, v]) => [`author.${k}`, v])));
      return setMsg({ tone: "error", text: res.error });
    }
    // The author's dates feed every one of their books' rights checks; reload this one.
    const fresh = await api<BookDetail>(`/admin/books/${book.id}`, { method: "GET" });
    setBusy(null);
    if (fresh.ok) setDetail(fresh.data);
    setMsg({ tone: "ok", text: "Author saved. Their books' rights checks ran again." });
  }

  async function uploadCover(file: File) {
    const form = new FormData();
    form.append("file", file);
    await run("cover", `/admin/books/${book.id}/cover`, form, "Cover uploaded.");
  }

  return (
    <>
      <PageHead
        title={book.title}
        sub={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <StatusPill status={book.status} />
            <span>{author.name}</span>
            <span className="text-[#555]">·</span>
            <span>
              {book.chapterCount} chapters · {book.wordCount.toLocaleString("en-IN")} words · {book.readingMinutes} min
            </span>
          </span>
        }
        actions={
          <>
            {book.status === "published" ? (
              <button type="button" className={btn.secondary} disabled={busy !== null} onClick={() => run("unpublish", `/admin/books/${book.id}/unpublish`, undefined, "Unpublished. Readers no longer see it.")}>
                {busy === "unpublish" ? "Unpublishing…" : "Unpublish"}
              </button>
            ) : (
              <button
                type="button"
                className={btn.primary}
                disabled={busy !== null || book.status === "taken_down"}
                title={book.status === "taken_down" ? "Taken down books can't be published from here." : undefined}
                onClick={() => run("publish", `/admin/books/${book.id}/publish`, undefined, "Published. It's live in the library.")}
              >
                {busy === "publish" ? "Publishing…" : "Publish"}
              </button>
            )}
            {book.status !== "taken_down" && (
              <button type="button" className={btn.secondary} disabled={busy !== null} onClick={() => setTakedown((v) => !v)}>
                Take down
              </button>
            )}
          </>
        }
      />

      <div className="mb-6 space-y-3">
        {msg && <FormAlert tone={msg.tone}>{msg.text}</FormAlert>}
        {takedown && (
          <form
            className="rounded-[10px] border border-[#4a2a2a] bg-[#1a1313] p-5"
            onSubmit={async (e) => {
              e.preventDefault();
              const reason = String(new FormData(e.currentTarget).get("reason") ?? "");
              if (await run("takedown", `/admin/books/${book.id}/takedown`, { reason }, "Taken down. It's out of the library and the reason is in the rights notes.")) setTakedown(false);
            }}
          >
            <p className="text-[13.5px] text-white">Take this book down</p>
            <p className="mt-1 text-[12.5px] leading-5 text-[#b99]">It leaves the library at once. Say why, for the record: who reported it and what they claim.</p>
            <textarea name="reason" required minLength={3} rows={3} className={`${inputBase} mt-4 w-full py-2`} placeholder="e.g. Rights holder report from …, claims the translation is still protected." />
            {fields.reason && <p className="mt-2 font-mono text-[11px] text-[#d58a8a]">{fields.reason}</p>}
            <div className="mt-4 flex gap-2">
              <button type="submit" className={btn.primary} disabled={busy !== null}>
                {busy === "takedown" ? "Taking down…" : "Take it down"}
              </button>
              <button type="button" className={btn.secondary} onClick={() => setTakedown(false)}>
                Cancel
              </button>
            </div>
          </form>
        )}
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="space-y-6">
          <Panel title="Rights check" aside={rc && <span className="font-mono text-[11px] text-[#666]">as of {rc.year}</span>}>
            {rc ? (
              <>
                <p className={`text-[13.5px] ${rc.publishable ? "text-white" : "text-[#e3a9a9]"}`}>{rc.publishable ? "Clear to publish." : "Blocked."} <span className="text-[#a8a8a8]">{rc.summary}</span></p>
                <dl className="mt-4 divide-y divide-[#1f1f1f] border-y border-[#1f1f1f]">
                  <CheckRow label="India" status={rc.india.status} reason={rc.india.reason} />
                  <CheckRow label="US" status={rc.us.status} reason={rc.us.reason} />
                  {rc.license && <CheckRow label="License" status={rc.license.status} reason={rc.license.reason} />}
                </dl>
                <p className="mt-4 text-[12px] leading-5 text-[#7a7a7a]">
                  Fix an “unknown” by filling in the author’s death year, the translator, or the publication year below. Every save runs the check again.
                </p>
              </>
            ) : (
              <p className="text-[13px] text-[#8a8a8a]">Not checked yet. Save the book once to run it.</p>
            )}
          </Panel>

          <Panel title="Book">
            <form onSubmit={saveBook} className="grid gap-5 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <Field label="Title" name="title" defaultValue={book.title} error={fields.title} required />
              </div>
              <div className="sm:col-span-2">
                <Field label="Subtitle" name="subtitle" defaultValue={book.subtitle ?? ""} error={fields.subtitle} />
              </div>
              <div className="sm:col-span-2">
                <TextArea label="Description" name="description" defaultValue={book.description ?? ""} error={fields.description} rows={5} />
              </div>
              <Field label="Language" name="language" defaultValue={book.language} error={fields.language} hint="e.g. en, hi" />
              <Field label="First published" name="publicationYear" type="number" defaultValue={book.publicationYear ?? ""} error={fields.publicationYear} hint="Year of the text we host" />
              <Field label="Translator" name="translatorName" defaultValue={book.translatorName ?? ""} error={fields.translatorName} hint="Leave empty if not a translation" />
              <Field label="Translator died" name="translatorDeathYear" type="number" defaultValue={book.translatorDeathYear ?? ""} error={fields.translatorDeathYear} />
              <fieldset className="sm:col-span-2">
                <legend className="mb-2 text-[12.5px] font-medium tracking-[-0.01em] text-[#d6d6d6]">Genres</legend>
                <div className="flex flex-wrap gap-1.5">
                  {genres.map((g) => (
                    <label key={g.id} className="cursor-pointer">
                      <input type="checkbox" name="genreIds" value={g.id} defaultChecked={book.genreIds.includes(g.id)} className="peer sr-only" />
                      <span className="block rounded-full border border-[#2b2b2b] px-2.5 py-1 text-[11.5px] text-[#8a8a8a] transition-colors hover:text-white peer-checked:border-[#e8e8e8] peer-checked:text-white peer-focus-visible:ring-1 peer-focus-visible:ring-[#888]">
                        {g.name}
                      </span>
                    </label>
                  ))}
                </div>
                {book.subjects.length > 0 && <p className="mt-3 font-mono text-[10.5px] leading-4 text-[#555]">Source subjects: {book.subjects.join(" · ")}</p>}
              </fieldset>
              <div className="sm:col-span-2">
                <TextArea label="Rights notes" name="rightsNotes" defaultValue={book.rightsNotes ?? ""} error={fields.rightsNotes} rows={3} hint="Private. Anything a reviewer should know." />
              </div>
              <div className="sm:col-span-2">
                <button type="submit" className={btn.primary} disabled={busy !== null}>
                  {busy === "book" ? "Saving…" : "Save book"}
                </button>
              </div>
            </form>
          </Panel>

          <Panel title={`Chapters (${chapters.length})`}>
            {chapters.length === 0 ? (
              <p className="text-[13px] text-[#8a8a8a]">No chapters. Re-run the import.</p>
            ) : (
              <ol className="max-h-[420px] divide-y divide-[#1f1f1f] overflow-y-auto">
                {chapters.map((c) => (
                  <li key={c.id} className="flex items-baseline gap-3 py-2 text-[13px]">
                    <span className="w-8 shrink-0 font-mono text-[11px] text-[#555]">{String(c.number).padStart(2, "0")}</span>
                    <span className="min-w-0 flex-1 truncate text-[#d6d6d6]">{c.title}</span>
                    <span className="font-mono text-[11px] tabular-nums text-[#666]">{c.wordCount.toLocaleString("en-IN")} w</span>
                    <a href={c.textUrl} target="_blank" rel="noreferrer" className="font-mono text-[11px] text-[#8a8a8a] hover:text-white">
                      view
                    </a>
                  </li>
                ))}
              </ol>
            )}
          </Panel>
        </div>

        <div className="space-y-6">
          <Panel title="Cover">
            <div className="flex gap-4">
              <div className="flex aspect-[2/3] w-[110px] shrink-0 items-center justify-center overflow-hidden rounded-[4px] border border-[#2b2b2b] bg-[#1a1a1a]">
                {book.coverUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={book.coverUrl} alt={`Cover of ${book.title}`} className="size-full object-cover" />
                ) : (
                  <span className="font-mono text-[10px] text-[#555]">no cover</span>
                )}
              </div>
              <div className="text-[12px] leading-5 text-[#8a8a8a]">
                <p>JPEG, PNG or WebP, up to 5 MB. Only use art we have the right to show: the source’s own cover, or one we made.</p>
                <label className={`${btn.secondary} mt-3 w-fit cursor-pointer`}>
                  {busy === "cover" ? "Uploading…" : book.coverUrl ? "Replace cover" : "Upload cover"}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="sr-only"
                    disabled={busy !== null}
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) void uploadCover(file);
                      e.target.value = "";
                    }}
                  />
                </label>
              </div>
            </div>
          </Panel>

          <AiPanel bookId={book.id} />

          <AudioPanel bookId={book.id} publishable={!!rc?.publishable && book.status !== "taken_down"} />

          <Panel title="Author" aside={author.deathYearSource && <span className="font-mono text-[10.5px] text-[#555]">death year from {author.deathYearSource}</span>}>
            <form onSubmit={saveAuthor} className="space-y-5">
              <Field label="Name" name="name" defaultValue={author.name} error={fields["author.name"]} required />
              <div className="grid grid-cols-2 gap-4">
                <Field label="Born" name="birthYear" type="number" defaultValue={author.birthYear ?? ""} error={fields["author.birthYear"]} />
                <Field label="Died" name="deathYear" type="number" defaultValue={author.deathYear ?? ""} error={fields["author.deathYear"]} />
              </div>
              <TextArea label="Bio" name="bio" defaultValue={author.bio ?? ""} error={fields["author.bio"]} rows={4} />
              <p className="text-[12px] leading-5 text-[#7a7a7a]">Changes here apply to every book by {author.name}.</p>
              <button type="submit" className={btn.secondary} disabled={busy !== null}>
                {busy === "author" ? "Saving…" : "Save author"}
              </button>
            </form>
          </Panel>

          <Panel title="Source">
            <dl className="space-y-3 text-[12.5px]">
              <Meta label="From">{SOURCE_LABEL[book.source] ?? book.source}</Meta>
              <Meta label="Source id">
                <span className="font-mono text-[11.5px]">{book.sourceId}</span>
              </Meta>
              {book.sourceUrl && (
                <Meta label="Page">
                  <a href={book.sourceUrl} target="_blank" rel="noreferrer" className="break-all text-[#e8e8e8] underline decoration-[#444] underline-offset-[3px] hover:text-white">
                    {book.sourceUrl}
                  </a>
                </Meta>
              )}
              <Meta label="License">
                {book.licenseUrl ? (
                  <a href={book.licenseUrl} target="_blank" rel="noreferrer" className="text-[#e8e8e8] underline decoration-[#444] underline-offset-[3px] hover:text-white">
                    {book.license}
                  </a>
                ) : (
                  book.license
                )}
              </Meta>
              <Meta label="Source says US PD">{book.sourceSaysUsPublicDomain ? "Yes" : "No"}</Meta>
              <Meta label="Added">{when(book.createdAt)}</Meta>
              {book.publishedAt && <Meta label="First published here">{when(book.publishedAt)}</Meta>}
            </dl>
          </Panel>
        </div>
      </div>
    </>
  );
}

function CheckRow({ label, status, reason }: { label: string; status: "pass" | "fail" | "unknown"; reason: string }) {
  const look = status === "pass" ? "text-white" : status === "fail" ? "text-[#e3a9a9]" : "text-[#c9b37a]";
  return (
    <div className="grid grid-cols-[72px_64px_1fr] items-baseline gap-3 py-3">
      <dt className="font-mono text-[11px] text-[#666]">{label}</dt>
      <dd className={`font-mono text-[11px] ${look}`}>{status}</dd>
      <dd className="text-[12.5px] leading-5 text-[#a8a8a8]">{reason}</dd>
    </div>
  );
}

function Meta({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[120px_1fr] gap-3">
      <dt className="font-mono text-[11px] leading-5 text-[#666]">{label}</dt>
      <dd className="leading-5 text-[#d6d6d6]">{children}</dd>
    </div>
  );
}

function TextArea({ label, error, hint, ...props }: React.TextareaHTMLAttributes<HTMLTextAreaElement> & { label: string; error?: string; hint?: string }) {
  return (
    <label className="block">
      <span className="mb-2 block text-[12.5px] font-medium tracking-[-0.01em] text-[#d6d6d6]">{label}</span>
      <textarea {...props} aria-invalid={error ? true : undefined} className={`${inputBase} w-full resize-y py-2 leading-5`} />
      {(error ?? hint) && <span className={`mt-2 block font-mono text-[11px] ${error ? "text-[#d58a8a]" : "text-[#666]"}`}>{error ?? hint}</span>}
    </label>
  );
}
