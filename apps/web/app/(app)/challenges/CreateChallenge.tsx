"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Field, FormAlert } from "../../components/forms/Fields";
import { inputBase } from "../../components/forms/styles";
import { btn } from "../../components/site/ui";
import { api } from "../../lib/client";

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export function CreateChallenge({ club }: { club?: { slug: string; name: string } }) {
  const today = new Date();
  const inAMonth = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 29);
  const [open, setOpen] = useState(Boolean(club));
  const [title, setTitle] = useState("");
  const [kind, setKind] = useState<"minutes" | "books">("minutes");
  const [target, setTarget] = useState("600");
  const [startsOn, setStartsOn] = useState(iso(today));
  const [endsOn, setEndsOn] = useState(iso(inAMonth));
  const [busy, setBusy] = useState(false);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [err, setErr] = useState<string | null>(null);
  const router = useRouter();

  if (!open)
    return (
      <button type="button" onClick={() => setOpen(true)} className={btn.primary}>
        Start a challenge
      </button>
    );

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    const res = await api<{ challenge: { id: string } }>("/challenges", { body: { title, kind, target: Number(target), startsOn, endsOn, clubSlug: club?.slug ?? null } });
    if (!res.ok) {
      setBusy(false);
      setFields(res.fields);
      return setErr(res.error);
    }
    router.push(`/challenges/${res.data.challenge.id}`);
  }

  return (
    <form onSubmit={submit} className="w-full space-y-4 rounded-[12px] border border-[#232323] bg-[#141414] p-5">
      <p className="text-[15px] font-medium text-white">{club ? `A challenge for ${club.name}` : "Start a challenge"}</p>
      <Field label="Name" value={title} onChange={(e) => setTitle(e.target.value)} error={fields.title} placeholder="Ten hours in March" maxLength={80} required />
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor="ch-kind" className="mb-2 block text-[12.5px] font-medium text-[#d6d6d6]">
            Goal
          </label>
          <select
            id="ch-kind"
            value={kind}
            onChange={(e) => {
              const k = e.target.value as "minutes" | "books";
              setKind(k);
              setTarget(k === "minutes" ? "600" : "2");
            }}
            className={`${inputBase} h-[40px] w-full`}
          >
            <option value="minutes">Minutes read or listened</option>
            <option value="books">Books finished</option>
          </select>
        </div>
        <Field label={kind === "minutes" ? "Minutes each" : "Books each"} type="number" min={1} max={100000} value={target} onChange={(e) => setTarget(e.target.value)} error={fields.target} required />
        <Field label="Starts" type="date" value={startsOn} onChange={(e) => setStartsOn(e.target.value)} error={fields.startsOn} required />
        <Field label="Ends" type="date" value={endsOn} onChange={(e) => setEndsOn(e.target.value)} error={fields.endsOn} required />
      </div>
      <p className="font-mono text-[10.5px] text-[#666]">Everyone&apos;s time counts in their own time zone, the same as streaks.</p>
      {err && <FormAlert>{err}</FormAlert>}
      <div className="flex gap-3">
        <button type="submit" disabled={busy} className={btn.primary}>
          {busy ? "Creating…" : "Create challenge"}
        </button>
        <button type="button" onClick={() => setOpen(false)} className={btn.text}>
          Cancel
        </button>
      </div>
    </form>
  );
}
