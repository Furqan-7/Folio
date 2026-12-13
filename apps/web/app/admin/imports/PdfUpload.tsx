"use client";
import { fieldErrors, PDF_IMPORT_LIMITS, pdfImportDetailsSchema, titleFromFileName } from "@folio/shared";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, type DragEvent } from "react";
import { btn } from "../../components/site/ui";
import { inputClass } from "../../components/forms/Fields";

type RowState = "ready" | "uploading" | "queued" | "failed";

interface Row {
  key: string;
  file: File;
  title: string;
  author: string;
  language: string;
  publicationYear: string;
  authorDeathYear: string;
  translatorName: string;
  translatorDeathYear: string;
  state: RowState;
  progress: number;
  message?: string;
  importId?: string;
  bookId?: string;
  errors: Record<string, string>;
}

const MAX_MB = PDF_IMPORT_LIMITS.maxFileBytes / 1024 / 1024;
const LANGUAGES = [
  ["en", "English"],
  ["hi", "Hindi"],
  ["ur", "Urdu"],
  ["bn", "Bengali"],
  ["ta", "Tamil"],
  ["mr", "Marathi"],
  ["fr", "French"],
  ["de", "German"],
  ["es", "Spanish"],
] as const;

function toYear(v: string) {
  const t = v.trim();
  return t === "" ? null : Number(t);
}

function mb(bytes: number) {
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

/** Sends one PDF and its details, reporting upload progress. fetch() can't report upload progress, so this uses XHR. */
function send(row: Row, details: unknown, onProgress: (p: number) => void) {
  return new Promise<{ status: number; json: Record<string, unknown> | null }>((resolve) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/admin/imports/pdf");
    xhr.withCredentials = true;
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total);
    xhr.onload = () => {
      let json: Record<string, unknown> | null = null;
      try {
        json = JSON.parse(xhr.responseText);
      } catch {}
      resolve({ status: xhr.status, json });
    };
    xhr.onerror = () => resolve({ status: 0, json: null });
    const form = new FormData();
    form.append("details", JSON.stringify(details));
    form.append("file", row.file, row.file.name);
    xhr.send(form);
  });
}

/**
 * Several PDFs at once. Each row gets its own details, because the rights check needs each book's
 * dates. Files go up one at a time, so a slow connection doesn't time out a whole batch.
 */
export function PdfUpload() {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [drag, setDrag] = useState(false);
  const [busy, setBusy] = useState(false);
  const [rejected, setRejected] = useState<string[]>([]);

  function patch(key: string, change: Partial<Row>) {
    setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...change } : r)));
  }

  function add(files: FileList | File[]) {
    const bad: string[] = [];
    const next: Row[] = [];
    for (const file of Array.from(files)) {
      if (!/\.pdf$/i.test(file.name) && file.type !== "application/pdf") {
        bad.push(`${file.name}: not a PDF`);
        continue;
      }
      if (file.size > PDF_IMPORT_LIMITS.maxFileBytes) {
        bad.push(`${file.name}: ${mb(file.size)}, over the ${MAX_MB} MB limit`);
        continue;
      }
      if (rows.some((r) => r.file.name === file.name && r.file.size === file.size)) continue;
      next.push({
        key: `${file.name}-${file.size}-${file.lastModified}-${Math.random()}`,
        file,
        title: titleFromFileName(file.name),
        author: "",
        language: "en",
        publicationYear: "",
        authorDeathYear: "",
        translatorName: "",
        translatorDeathYear: "",
        state: "ready",
        progress: 0,
        errors: {},
      });
    }
    setRejected(bad);
    setRows((rs) => [...rs, ...next]);
  }

  function onDrop(e: DragEvent) {
    e.preventDefault();
    setDrag(false);
    if (!busy) add(e.dataTransfer.files);
  }

  async function uploadAll() {
    // Check every row first, so mistakes show up before anything is sent.
    const checked = rows.map((r) => {
      if (r.state !== "ready" && r.state !== "failed") return { row: r, details: null };
      const parsed = pdfImportDetailsSchema.safeParse({
        title: r.title,
        author: r.author,
        language: r.language,
        publicationYear: toYear(r.publicationYear),
        authorDeathYear: toYear(r.authorDeathYear),
        translatorName: r.translatorName,
        translatorDeathYear: toYear(r.translatorDeathYear),
      });
      return parsed.success ? { row: r, details: parsed.data } : { row: { ...r, errors: fieldErrors(parsed.error) }, details: null, invalid: true };
    });
    setRows(checked.map((c) => (c.invalid ? c.row : { ...c.row, errors: {} })));
    if (checked.some((c) => c.invalid)) return;

    setBusy(true);
    for (const { row, details } of checked) {
      if (!details) continue;
      patch(row.key, { state: "uploading", progress: 0, message: undefined });
      const { status, json } = await send(row, details, (p) => patch(row.key, { progress: p }));
      const job = json?.import as { id: string } | undefined;
      if (status >= 200 && status < 300 && job) {
        patch(row.key, {
          state: "queued",
          progress: 1,
          importId: job.id,
          message: json?.duplicate ? "Already being converted." : "Uploaded. Converting…",
        });
      } else {
        const fields = (json?.fields ?? {}) as Record<string, string>;
        patch(row.key, {
          state: "failed",
          message: status === 0 ? "Couldn't reach Folio. Check the connection and try again." : String(json?.error ?? "Upload failed."),
          bookId: fields.bookId,
          errors: fields,
        });
      }
    }
    setBusy(false);
    router.refresh();
  }

  const pending = rows.filter((r) => r.state === "ready" || r.state === "failed").length;

  return (
    <div className="max-w-[1040px]">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDrag(true);
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={onDrop}
        className={`flex flex-col items-center justify-center rounded-[10px] border border-dashed px-6 py-9 text-center transition-colors ${drag ? "border-[#e8e8e8] bg-[#181818]" : "border-[#2f2f2f] bg-[#121212]"}`}
      >
        <p className="text-[14px] text-white">Drop PDFs here</p>
        <p className="mt-1.5 max-w-[520px] text-[12.5px] leading-5 text-[#8a8a8a]">
          Each one is converted once into chapters, the same as every other book; readers never get the PDF. Text PDFs only (no scans), up to {MAX_MB} MB each.
        </p>
        <button type="button" className={`${btn.secondary} mt-4`} disabled={busy} onClick={() => input.current?.click()}>
          Choose files
        </button>
        <input
          ref={input}
          type="file"
          accept="application/pdf,.pdf"
          multiple
          hidden
          onChange={(e) => {
            if (e.target.files) add(e.target.files);
            e.target.value = "";
          }}
        />
      </div>
      {rejected.length > 0 && (
        <ul className="mt-3 space-y-1 font-mono text-[11.5px] text-[#e3a9a9]">
          {rejected.map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ul>
      )}

      {rows.length > 0 && (
        <>
          <p className="mb-3 mt-6 text-[12.5px] leading-5 text-[#8a8a8a]">
            The dates decide whether a book may be published: in India the author (and any translator) must have died in 1965 or earlier; in the US the book must
            have been first published in 1930 or earlier. Leave the author&apos;s death year empty to look it up.
          </p>
          <ul className="space-y-2.5">
            {rows.map((r) => (
              <PdfRow key={r.key} row={r} locked={busy || r.state === "uploading" || r.state === "queued"} onChange={(c) => patch(r.key, c)} onRemove={() => setRows((rs) => rs.filter((x) => x.key !== r.key))} />
            ))}
          </ul>
          <div className="mt-5 flex flex-wrap items-center gap-4">
            <button type="button" className={btn.primary} disabled={busy || pending === 0} onClick={uploadAll}>
              {busy ? "Uploading…" : pending === 1 ? "Upload 1 PDF" : `Upload ${pending} PDFs`}
            </button>
            {!busy && rows.some((r) => r.state === "queued") && (
              <button type="button" className={btn.text} onClick={() => setRows((rs) => rs.filter((r) => r.state !== "queued"))}>
                Clear uploaded
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );
}

function PdfRow({ row, locked, onChange, onRemove }: { row: Row; locked: boolean; onChange: (c: Partial<Row>) => void; onRemove: () => void }) {
  const small = `${inputClass} h-[34px] text-[13px]`;
  const err = (k: string) => row.errors[k] && <span className="mt-1 block text-[11.5px] text-[#e3a9a9]">{row.errors[k]}</span>;
  const label = "mb-1 block font-mono text-[10.5px] text-[#666]";
  return (
    <li className="rounded-[10px] border border-[#232323] bg-[#141414] p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <p className="min-w-0 truncate font-mono text-[11.5px] text-[#9a9a9a]" title={row.file.name}>
          {row.file.name} · {mb(row.file.size)}
        </p>
        <div className="flex items-center gap-3">
          <RowStatus row={row} />
          {!locked && (
            <button type="button" onClick={onRemove} className="font-mono text-[11px] text-[#8a8a8a] hover:text-white" aria-label={`Remove ${row.file.name}`}>
              remove
            </button>
          )}
        </div>
      </div>
      <fieldset disabled={locked} className="grid grid-cols-2 gap-3 md:grid-cols-[2fr_1.5fr_1fr_1fr_1fr]">
        <label className="col-span-2 md:col-span-1">
          <span className={label}>Title</span>
          <input className={small} value={row.title} onChange={(e) => onChange({ title: e.target.value })} aria-invalid={Boolean(row.errors.title)} />
          {err("title")}
        </label>
        <label className="col-span-2 md:col-span-1">
          <span className={label}>Author</span>
          <input className={small} value={row.author} placeholder="Jane Austen" onChange={(e) => onChange({ author: e.target.value })} aria-invalid={Boolean(row.errors.author)} />
          {err("author")}
        </label>
        <label>
          <span className={label}>Language</span>
          <select className={small} value={row.language} onChange={(e) => onChange({ language: e.target.value })}>
            {LANGUAGES.map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span className={label}>First published</span>
          <input className={small} inputMode="numeric" placeholder="1813" value={row.publicationYear} onChange={(e) => onChange({ publicationYear: e.target.value })} aria-invalid={Boolean(row.errors.publicationYear)} />
          {err("publicationYear")}
        </label>
        <label>
          <span className={label}>Author died</span>
          <input className={small} inputMode="numeric" placeholder="1817" value={row.authorDeathYear} onChange={(e) => onChange({ authorDeathYear: e.target.value })} aria-invalid={Boolean(row.errors.authorDeathYear)} />
          {err("authorDeathYear")}
        </label>
        <details className="col-span-2 md:col-span-5" open={Boolean(row.translatorName)}>
          <summary className="cursor-pointer font-mono text-[11px] text-[#8a8a8a] hover:text-white">Translated?</summary>
          <div className="mt-2 grid grid-cols-2 gap-3 md:grid-cols-[2fr_1fr]">
            <label>
              <span className={label}>Translator</span>
              <input className={small} value={row.translatorName} onChange={(e) => onChange({ translatorName: e.target.value })} />
              {err("translatorName")}
            </label>
            <label>
              <span className={label}>Translator died</span>
              <input className={small} inputMode="numeric" value={row.translatorDeathYear} onChange={(e) => onChange({ translatorDeathYear: e.target.value })} aria-invalid={Boolean(row.errors.translatorDeathYear)} />
              {err("translatorDeathYear")}
            </label>
          </div>
        </details>
      </fieldset>
      {row.state === "uploading" && (
        <div className="mt-3 h-[3px] overflow-hidden rounded-full bg-[#232323]" role="progressbar" aria-valuenow={Math.round(row.progress * 100)} aria-valuemin={0} aria-valuemax={100}>
          <div className="h-full bg-[#e8e8e8] transition-[width]" style={{ width: `${Math.round(row.progress * 100)}%` }} />
        </div>
      )}
      {row.message && (
        <p className={`mt-3 text-[12.5px] leading-5 ${row.state === "failed" ? "text-[#e3a9a9]" : "text-[#9a9a9a]"}`}>
          {row.message}{" "}
          {row.importId && (
            <Link href={`/admin/imports/${row.importId}`} className="text-white underline decoration-[#444] underline-offset-[3px]">
              Follow the conversion
            </Link>
          )}
          {row.bookId && (
            <Link href={`/admin/books/${row.bookId}/chapters`} className="text-white underline decoration-[#444] underline-offset-[3px]">
              Open the book
            </Link>
          )}
        </p>
      )}
    </li>
  );
}

function RowStatus({ row }: { row: Row }) {
  const look: Record<RowState, [string, string]> = {
    ready: ["Ready", "border-[#333] text-[#9a9a9a]"],
    uploading: [`Uploading ${Math.round(row.progress * 100)}%`, "border-[#7a7a7a] text-[#e8e8e8]"],
    queued: ["Uploaded", "border-[#e8e8e8] text-white"],
    failed: ["Failed", "border-[#6a3a3a] text-[#e3a9a9]"],
  };
  const [text, cls] = look[row.state];
  return <span className={`inline-flex whitespace-nowrap rounded-full border px-2 py-[2px] text-[10.5px] ${cls}`}>{text}</span>;
}
