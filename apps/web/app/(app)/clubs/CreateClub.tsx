"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Field, FormAlert } from "../../components/forms/Fields";
import { inputBase } from "../../components/forms/styles";
import { btn } from "../../components/site/ui";
import { api } from "../../lib/client";
import { Toggle } from "../settings/SettingsForms";

export function CreateClub({ bookSlug: initialBook }: { bookSlug?: string }) {
  const [open, setOpen] = useState(Boolean(initialBook));
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [bookSlug, setBookSlug] = useState(initialBook ?? "");
  const [isPublic, setIsPublic] = useState(true);
  const [busy, setBusy] = useState(false);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [err, setErr] = useState<string | null>(null);
  const router = useRouter();

  if (!open)
    return (
      <button type="button" onClick={() => setOpen(true)} className={btn.primary}>
        Start a club
      </button>
    );

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    const res = await api<{ club: { slug: string } }>("/clubs", { body: { name, description: description || null, bookSlug: bookSlug.trim() || null, isPublic } });
    if (!res.ok) {
      setBusy(false);
      setFields(res.fields);
      return setErr(res.error);
    }
    router.push(`/clubs/${res.data.club.slug}`);
  }

  return (
    <form onSubmit={submit} className="w-full space-y-4 rounded-[12px] border border-[#232323] bg-[#141414] p-5">
      <p className="text-[15px] font-medium text-white">Start a club</p>
      <Field label="Name" value={name} onChange={(e) => setName(e.target.value)} error={fields.name} maxLength={60} required />
      <Field
        label="Book (optional)"
        value={bookSlug}
        onChange={(e) => setBookSlug(e.target.value)}
        error={fields.bookSlug}
        hint="The book's link name, as in /books/frankenstein. Or start a club from a book's page."
        placeholder="frankenstein"
      />
      <div>
        <label htmlFor="club-about" className="mb-2 block text-[12.5px] font-medium text-[#d6d6d6]">
          About (optional)
        </label>
        <textarea id="club-about" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={500} rows={3} className={`${inputBase} w-full py-2.5 leading-5`} placeholder="Two chapters a week, Sundays." />
      </div>
      <div className="flex items-center justify-between gap-6">
        <div>
          <p className="text-[13.5px] text-[#e8e8e8]">Anyone can join</p>
          <p className="mt-0.5 text-[12px] text-[#666]">Off: only people with the invite link can see it and join.</p>
        </div>
        <Toggle label="Anyone can join" on={isPublic} onChange={setIsPublic} />
      </div>
      {err && <FormAlert>{err}</FormAlert>}
      <div className="flex gap-3">
        <button type="submit" disabled={busy} className={btn.primary}>
          {busy ? "Creating…" : "Create club"}
        </button>
        <button type="button" onClick={() => setOpen(false)} className={btn.text}>
          Cancel
        </button>
      </div>
    </form>
  );
}
