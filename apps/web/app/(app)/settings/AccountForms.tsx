"use client";
import Link from "next/link";
import { useRef, useState } from "react";
import {
  AUTO_VOICE,
  READER_FONTS,
  READER_THEMES,
  VOICES,
  type AudioSettings,
  type PrivacySettings,
  type ReaderSettings,
} from "@folio/shared";
import { Avatar } from "../../components/people/Avatar";
import { Field, FormAlert } from "../../components/forms/Fields";
import { inputBase } from "../../components/forms/styles";
import { btn } from "../../components/site/ui";
import { api } from "../../lib/client";
import type { PublicUser } from "../../lib/types";
import { Note, Row, Section, Toggle, useSaver } from "./SettingsForms";

interface Genre {
  id: number;
  name: string;
}

export function ProfileSettings({ me, genres }: { me: PublicUser; genres: Genre[] }) {
  const [name, setName] = useState(me.name);
  const [username, setUsername] = useState(me.username ?? "");
  const [bio, setBio] = useState(me.bio ?? "");
  const [isPublic, setIsPublic] = useState(me.isProfilePublic);
  const [favs, setFavs] = useState<number[]>(me.favouriteGenreIds);
  const [avatar, setAvatar] = useState(me.avatarUrl);
  const [busy, setBusy] = useState(false);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [status, setStatus] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const [saved, setSaved] = useState(me.username);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setStatus(null);
    const res = await api<{ user: PublicUser }>("/me/profile", {
      method: "PUT",
      body: { name, username: username.trim() || null, bio: bio.trim() || null, isProfilePublic: isPublic, favouriteGenreIds: favs },
    });
    setBusy(false);
    if (!res.ok) {
      setFields(res.fields);
      return setStatus({ tone: "error", text: res.error });
    }
    setFields({});
    setUsername(res.data.user.username ?? "");
    setSaved(res.data.user.username);
    setStatus({ tone: "ok", text: "Profile saved." });
  }

  async function upload(f: File) {
    const body = new FormData();
    body.append("file", f);
    setStatus(null);
    const res = await api<{ user: PublicUser }>("/me/avatar", { body });
    if (!res.ok) return setStatus({ tone: "error", text: res.error });
    setAvatar(res.data.user.avatarUrl);
  }

  async function removePhoto() {
    const res = await api<{ user: PublicUser }>("/me/avatar", { method: "DELETE" });
    if (res.ok) setAvatar(null);
  }

  return (
    <Section id="profile" title="Profile" sub="How other readers see you, if you make your profile public.">
      <form onSubmit={save} className="space-y-5 py-5">
        <div className="flex items-center gap-4">
          <Avatar name={name} url={avatar} size={56} />
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => file.current?.click()} className={`${btn.secondary} h-[34px]`}>
              {avatar ? "Change photo" : "Add a photo"}
            </button>
            {avatar && (
              <button type="button" onClick={removePhoto} className={`${btn.text} h-[34px]`}>
                Remove
              </button>
            )}
            <input
              ref={file}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void upload(f);
                e.target.value = "";
              }}
            />
          </div>
          <p className="font-mono text-[11px] text-[#666]">JPEG, PNG or WebP, up to 2 MB.</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Name" value={name} onChange={(e) => setName(e.target.value)} error={fields.name} maxLength={80} required />
          <Field
            label="Username"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            error={fields.username}
            hint={username ? `folio link: /u/${username.toLowerCase()}` : "3–24 letters, numbers or underscores."}
            maxLength={24}
            autoComplete="username"
          />
        </div>
        <div>
          <label htmlFor="bio" className="mb-2 block text-[12.5px] font-medium tracking-[-0.01em] text-[#d6d6d6]">
            Bio
          </label>
          <textarea
            id="bio"
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            maxLength={280}
            rows={3}
            className={`${inputBase} w-full resize-y py-2.5 leading-5`}
            placeholder="What you like to read."
          />
          <p className="mt-2 font-mono text-[11px] text-[#666]">{fields.bio ?? `${bio.length}/280`}</p>
        </div>
        {genres.length > 0 && (
          <fieldset>
            <legend className="mb-2 text-[12.5px] font-medium tracking-[-0.01em] text-[#d6d6d6]">Favourite genres</legend>
            <div className="flex flex-wrap gap-2">
              {genres.map((g) => {
                const on = favs.includes(g.id);
                return (
                  <button
                    key={g.id}
                    type="button"
                    aria-pressed={on}
                    onClick={() => setFavs((xs) => (on ? xs.filter((x) => x !== g.id) : [...xs, g.id].slice(0, 20)))}
                    className={`h-[30px] rounded-full border px-3 text-[12.5px] transition-colors ${on ? "border-[#e8e8e8] bg-[#e8e8e8] text-[#111]" : "border-[#2b2b2b] bg-[#141414] text-[#bcbcbc] hover:border-[#444]"}`}
                  >
                    {g.name}
                  </button>
                );
              })}
            </div>
          </fieldset>
        )}
        <div className="flex items-center justify-between gap-6 border-t border-[#191919] pt-5">
          <div className="max-w-[440px]">
            <p className="text-[13.5px] text-[#e8e8e8]">Public profile</p>
            <p className="mt-0.5 text-[12px] leading-5 text-[#666]">
              Anyone with the link sees your name, photo, bio, streak and badges, and readers can follow you. Off, only you can see it.
            </p>
          </div>
          <Toggle label="Public profile" on={isPublic} onChange={setIsPublic} />
        </div>
        {status && <FormAlert tone={status.tone}>{status.text}</FormAlert>}
        <div className="flex flex-wrap items-center gap-3">
          <button type="submit" disabled={busy} className={btn.primary}>
            {busy ? "Saving…" : "Save profile"}
          </button>
          {saved && (
            <Link href={`/u/${saved}`} className={btn.text}>
              View your profile
            </Link>
          )}
        </div>
      </form>
    </Section>
  );
}

export function PasswordSettings({ hasPassword }: { hasPassword: boolean }) {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [busy, setBusy] = useState(false);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [status, setStatus] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [has, setHas] = useState(hasPassword);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setStatus(null);
    const res = await api("/me/password", { method: "PUT", body: { current: has ? current : undefined, next } });
    setBusy(false);
    if (!res.ok) {
      setFields(res.fields);
      return setStatus({ tone: "error", text: res.error });
    }
    setFields({});
    setCurrent("");
    setNext("");
    setHas(true);
    setStatus({ tone: "ok", text: "Password changed. Other devices were signed out." });
  }

  return (
    <Section id="password" title="Password" sub={has ? "Changing it signs you out everywhere else." : "You sign in with Google. Add a password to sign in with your email too."}>
      <form onSubmit={submit} className="grid gap-4 py-5 sm:grid-cols-2">
        {has && (
          <Field label="Current password" type="password" value={current} onChange={(e) => setCurrent(e.target.value)} error={fields.current} autoComplete="current-password" required />
        )}
        <Field label="New password" type="password" value={next} onChange={(e) => setNext(e.target.value)} error={fields.next} hint="At least 8 characters" autoComplete="new-password" minLength={8} required />
        {status && (
          <div className="sm:col-span-2">
            <FormAlert tone={status.tone}>{status.text}</FormAlert>
          </div>
        )}
        <div className="sm:col-span-2">
          <button type="submit" disabled={busy} className={btn.secondary}>
            {busy ? "Saving…" : has ? "Change password" : "Add password"}
          </button>
        </div>
      </form>
    </Section>
  );
}

const THEME_LABEL: Record<(typeof READER_THEMES)[number], string> = { light: "Light", sepia: "Sepia", dark: "Dark" };
const FONT_LABEL: Record<(typeof READER_FONTS)[number], string> = { serif: "Serif", sans: "Sans", mono: "Mono" };

export function ReadingSettings({ initial }: { initial: ReaderSettings }) {
  const [s, setS] = useState(initial);
  const { save, note, error } = useSaver<ReaderSettings>("/me/preferences/reader");
  const update = (patch: Partial<ReaderSettings>) => {
    const next = { ...s, ...patch };
    setS(next);
    void save(next);
  };
  return (
    <Section id="reading" title="Reading" sub="How books open in the reader. You can change these while reading too.">
      <Row label="Theme">
        <select value={s.theme} onChange={(e) => update({ theme: e.target.value as ReaderSettings["theme"] })} aria-label="Theme" className={`${inputBase} h-[34px] text-[13px]`}>
          {READER_THEMES.map((t) => (
            <option key={t} value={t}>
              {THEME_LABEL[t]}
            </option>
          ))}
        </select>
      </Row>
      <Row label="Font">
        <select value={s.font} onChange={(e) => update({ font: e.target.value as ReaderSettings["font"] })} aria-label="Font" className={`${inputBase} h-[34px] text-[13px]`}>
          {READER_FONTS.map((f) => (
            <option key={f} value={f}>
              {FONT_LABEL[f]}
            </option>
          ))}
        </select>
      </Row>
      <Row label="Text size" hint={`${s.fontSize} px`}>
        <input type="range" min={14} max={30} value={s.fontSize} onChange={(e) => update({ fontSize: Number(e.target.value) })} aria-label="Text size" className="w-[180px] accent-[#e8e8e8]" />
      </Row>
      <Note text={note} error={error} />
    </Section>
  );
}

export function AudioDefaults({ initial, premium }: { initial: AudioSettings; premium: boolean }) {
  const [s, setS] = useState(initial);
  const { save, note, error } = useSaver<AudioSettings>("/me/preferences/audio");
  const update = (patch: Partial<AudioSettings>) => {
    const next = { ...s, ...patch };
    setS(next);
    void save(next);
  };
  return (
    <Section id="listening" title="Listening" sub="Defaults for the player.">
      <Row label="Voice" hint="Folio narration where a book has it in this voice; otherwise your device's voice.">
        <select value={s.voiceId} onChange={(e) => update({ voiceId: e.target.value })} aria-label="Voice" className={`${inputBase} h-[34px] max-w-[240px] text-[13px]`}>
          <option value={AUTO_VOICE}>Automatic</option>
          {VOICES.map((v) => (
            <option key={v.id} value={v.id} disabled={v.tier === "premium" && !premium}>
              {v.label}, {v.accent} {v.tier === "premium" && !premium ? "(Premium)" : ""}
            </option>
          ))}
        </select>
      </Row>
      <Row label="Speed" hint={`${s.speed.toFixed(2).replace(/0$/, "")}×`}>
        <input type="range" min={0.75} max={2} step={0.25} value={s.speed} onChange={(e) => update({ speed: Number(e.target.value) })} aria-label="Speed" className="w-[180px] accent-[#e8e8e8]" />
      </Row>
      <Row label="Play the next chapter" hint="Carry on to the next chapter when one ends.">
        <Toggle label="Play the next chapter" on={s.autoplayNext} onChange={(v) => update({ autoplayNext: v })} />
      </Row>
      <Note text={note} error={error} />
    </Section>
  );
}

export function PrivacySettingsForm({ initial, isPublic }: { initial: PrivacySettings; isPublic: boolean }) {
  const [s, setS] = useState(initial);
  const { save, note, error } = useSaver<PrivacySettings>("/me/privacy");
  return (
    <Section id="privacy" title="Privacy" sub="Folio never shows your notes, highlights or questions to anyone.">
      <Row
        label="Share what I read"
        hint={
          isPublic
            ? "Books you start, finish and review show in your followers' feeds, on their leaderboards and on your profile."
            : "Your profile is private, so nobody sees your reading. Make it public above to share it."
        }
      >
        <Toggle
          label="Share what I read"
          on={s.activity === "followers"}
          onChange={(v) => {
            const next: PrivacySettings = { activity: v ? "followers" : "nobody" };
            setS(next);
            void save(next);
          }}
        />
      </Row>
      <Row label="Your data" hint="Download everything Folio holds about you, as a JSON file.">
        <a href="/api/me/export" className={`${btn.secondary} h-[34px]`} download>
          Download my data
        </a>
      </Row>
      <Note text={note} error={error} />
    </Section>
  );
}

export function DangerZone({ email, hasPassword }: { email: string; hasPassword: boolean }) {
  const [open, setOpen] = useState(false);
  const [confirm, setConfirm] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function remove(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    const res = await api("/me", { method: "DELETE", body: { confirm, password: hasPassword ? password : undefined } });
    if (!res.ok) {
      setBusy(false);
      return setErr(res.error);
    }
    window.location.assign("/");
  }

  return (
    <Section id="delete" title="Delete account" sub="Removes your account, shelves, notes, streak and everything else, straight away. It can't be undone.">
      {!open ? (
        <div className="py-5">
          <button type="button" onClick={() => setOpen(true)} className={`${btn.secondary} border-[#4a2a2a] text-[#e3a9a9] hover:border-[#6a3a3a]`}>
            Delete my account…
          </button>
        </div>
      ) : (
        <form onSubmit={remove} className="grid gap-4 py-5 sm:grid-cols-2">
          <Field label={`Type ${email} to confirm`} value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="off" required />
          {hasPassword && <Field label="Password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required />}
          {err && (
            <div className="sm:col-span-2">
              <FormAlert>{err}</FormAlert>
            </div>
          )}
          <div className="flex gap-3 sm:col-span-2">
            <button
              type="submit"
              disabled={busy || confirm.trim().toLowerCase() !== email.toLowerCase()}
              className={`${btn.secondary} border-[#4a2a2a] text-[#e3a9a9] hover:border-[#6a3a3a] disabled:opacity-40`}
            >
              {busy ? "Deleting…" : "Delete everything"}
            </button>
            <button type="button" onClick={() => setOpen(false)} className={btn.text}>
              Keep my account
            </button>
          </div>
        </form>
      )}
    </Section>
  );
}
