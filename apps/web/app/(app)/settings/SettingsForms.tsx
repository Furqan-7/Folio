"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { DAILY_MINUTES_CHOICES, type DownloadSettings, type NotificationSettings } from "@folio/shared";
import { inputBase } from "../../components/forms/styles";
import { btn } from "../../components/site/ui";
import { api } from "../../lib/client";
import { clearDownloads, formatBytes, listDownloads, offlineSupported, removeDownload, type DownloadManifest } from "../../lib/offline";

export function Section({ id, title, sub, children }: { id: string; title: string; sub: string; children: React.ReactNode }) {
  return (
    <section id={id} className="scroll-mt-24">
      <h2 className="text-[15.5px] font-medium tracking-[-0.01em] text-white">{title}</h2>
      <p className="mt-1.5 text-[13px] leading-5 text-[#8a8a8a]">{sub}</p>
      <div className="mt-5 divide-y divide-[#191919] border-y border-[#191919]">{children}</div>
    </section>
  );
}

export function Row({ label, hint, children }: { label: string; hint?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 py-4">
      <div className="min-w-0 max-w-[440px]">
        <p className="text-[13.5px] text-[#e8e8e8]">{label}</p>
        {hint && <p className="mt-0.5 text-[12px] leading-5 text-[#666]">{hint}</p>}
      </div>
      <div className="flex items-center gap-2">{children}</div>
    </div>
  );
}

export function Toggle({ on, onChange, label, disabled }: { on: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!on)}
      className={`relative h-[22px] w-[38px] shrink-0 rounded-full border transition-colors disabled:opacity-40 ${on ? "border-[#e8e8e8] bg-[#e8e8e8]" : "border-[#333] bg-[#1b1b1b]"}`}
    >
      <span className={`absolute top-[2px] size-[16px] rounded-full transition-[left] ${on ? "left-[18px] bg-[#111]" : "left-[2px] bg-[#8a8a8a]"}`} />
    </button>
  );
}

export function useSaver<T>(path: string) {
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | string>("idle");
  async function save(body: T) {
    setStatus("saving");
    const res = await api(path, { method: "PUT", body });
    setStatus(res.ok ? "saved" : res.error);
  }
  const note = status === "idle" ? null : status === "saving" ? "Saving…" : status === "saved" ? "Saved." : status;
  return { save, note, error: status !== "idle" && status !== "saving" && status !== "saved" };
}

export function Note({ text, error }: { text: string | null; error: boolean }) {
  if (!text) return null;
  return <p className={`mt-3 font-mono text-[11px] ${error ? "text-[#e3a9a9]" : "text-[#666]"}`} role="status">{text}</p>;
}

export function HabitSettings({ timezone: tz0, dailyGoalMinutes: d0 }: { timezone: string; dailyGoalMinutes: number | null }) {
  const [tz, setTz] = useState(tz0);
  const [daily, setDaily] = useState<number | null>(d0);
  const { save, note, error } = useSaver<{ timezone?: string; dailyGoalMinutes?: number | null }>("/me/habits");
  const zones = useMemo(() => (typeof Intl.supportedValuesOf === "function" ? Intl.supportedValuesOf("timeZone") : [tz0]), [tz0]);
  const [device, setDevice] = useState<string | null>(null);
  useEffect(() => setDevice(Intl.DateTimeFormat().resolvedOptions().timeZone), []);

  return (
    <Section id="habits" title="Reading habit" sub="Your streak counts days in your own time zone. A day counts after one minute of reading or listening.">
      <Row label="Daily goal" hint="Shown on your progress page. It doesn't change what counts for the streak.">
        <select
          value={daily ?? ""}
          onChange={(e) => {
            const v = e.target.value ? Number(e.target.value) : null;
            setDaily(v);
            void save({ dailyGoalMinutes: v });
          }}
          aria-label="Daily goal"
          className={`${inputBase} h-[34px] text-[13px]`}
        >
          <option value="">No daily goal</option>
          {DAILY_MINUTES_CHOICES.map((m) => (
            <option key={m} value={m}>
              {m} minutes a day
            </option>
          ))}
        </select>
      </Row>
      <Row label="Time zone" hint={device && device !== tz ? <>This device is in {device.replace(/_/g, " ")}.</> : "When your day starts and ends, and when reminders go out."}>
        {device && device !== tz && (
          <button
            type="button"
            onClick={() => {
              setTz(device);
              void save({ timezone: device });
            }}
            className={`${btn.secondary} h-[34px]`}
          >
            Use {device.split("/").pop()?.replace(/_/g, " ")}
          </button>
        )}
        <select
          value={tz}
          onChange={(e) => {
            setTz(e.target.value);
            void save({ timezone: e.target.value });
          }}
          aria-label="Time zone"
          className={`${inputBase} h-[34px] max-w-[220px] text-[13px]`}
        >
          {!zones.includes(tz) && <option value={tz}>{tz}</option>}
          {zones.map((z) => (
            <option key={z} value={z}>
              {z.replace(/_/g, " ")}
            </option>
          ))}
        </select>
      </Row>
      <Note text={note} error={error} />
    </Section>
  );
}

export function NotificationsSettings({ initial, emailVerified }: { initial: NotificationSettings; emailVerified: boolean }) {
  const [s, setS] = useState(initial);
  const { save, note, error } = useSaver<NotificationSettings>("/me/preferences/notifications");
  const update = (patch: Partial<NotificationSettings>) => {
    const next = { ...s, ...patch };
    setS(next);
    void save(next);
  };
  return (
    <Section id="notifications" title="Notifications" sub="Everything shows in your notifications. Choose what else reaches you.">
      <Row label="Daily reminder" hint="A nudge at this time if you haven't read yet today.">
        {s.reminderTime !== null && (
          <input
            type="time"
            value={s.reminderTime}
            onChange={(e) => e.target.value && update({ reminderTime: e.target.value })}
            aria-label="Reminder time"
            className={`${inputBase} h-[34px] w-[110px] text-[13px] [color-scheme:dark]`}
          />
        )}
        <Toggle label="Daily reminder" on={s.reminderTime !== null} onChange={(v) => update({ reminderTime: v ? "20:00" : null })} />
      </Row>
      <Row label="Streak at risk" hint="In the evening, if your streak would end at midnight.">
        <Toggle label="Streak at risk" on={s.streakAlerts} onChange={(v) => update({ streakAlerts: v })} />
      </Row>
      <Row label="New books" hint="When a book in your favourite genres, or by an author you read, joins the library.">
        <Toggle label="New books" on={s.newBookAlerts} onChange={(v) => update({ newBookAlerts: v })} />
      </Row>
      <Row label="Push to the app" hint="On phones with the Folio app and notifications allowed.">
        <Toggle label="Push to the app" on={s.push} onChange={(v) => update({ push: v })} />
      </Row>
      <Row
        label="Email too"
        hint={
          emailVerified ? (
            "Reminders and alerts by email as well. Account emails are always sent."
          ) : (
            <>
              Confirm your email first, from your{" "}
              <Link href="/account" className="underline decoration-[#444] underline-offset-[3px]">
                account
              </Link>
              .
            </>
          )
        }
      >
        <Toggle label="Email too" on={s.email && emailVerified} disabled={!emailVerified} onChange={(v) => update({ email: v })} />
      </Row>
      <Note text={note} error={error} />
    </Section>
  );
}

export function DownloadsSettings({ initial, limit }: { initial: DownloadSettings; limit: number | null }) {
  const [s, setS] = useState(initial);
  const { save, note, error } = useSaver<DownloadSettings>("/me/preferences/downloads");
  const [items, setItems] = useState<DownloadManifest[] | null>(null);
  const [supported, setSupported] = useState(true);
  useEffect(() => {
    setSupported(offlineSupported());
    void listDownloads().then(setItems);
  }, []);
  const update = (patch: Partial<DownloadSettings>) => {
    const next = { ...s, ...patch };
    setS(next);
    void save(next);
  };
  const used = items?.reduce((a, d) => a + d.bytes, 0) ?? 0;
  return (
    <Section id="downloads" title="Downloads" sub={limit === null ? "Keep any number of books for reading without a connection." : `Keep up to ${limit} books on each device on the free plan.`}>
      <Row label="Include narration" hint="Also download the AI narration, where a book has it. Much bigger than the text.">
        <Toggle label="Include narration" on={s.includeAudio} onChange={(v) => update({ includeAudio: v })} />
      </Row>
      <Row label="Wi-Fi only" hint="For the mobile app: wait for Wi-Fi before downloading. Browsers can't tell what connection you're on.">
        <Toggle label="Wi-Fi only" on={s.wifiOnly} onChange={(v) => update({ wifiOnly: v })} />
      </Row>
      <Row label="On this device" hint={!supported ? "This browser can't keep books offline." : items === null ? "Checking…" : items.length ? `${items.length} ${items.length === 1 ? "book" : "books"}, ${formatBytes(used)}` : "No books downloaded."}>
        {!!items?.length && (
          <button
            type="button"
            onClick={async () => {
              await clearDownloads();
              setItems([]);
            }}
            className={`${btn.secondary} h-[34px]`}
          >
            Clear downloads
          </button>
        )}
      </Row>
      {!!items?.length && (
        <ul className="py-2">
          {items.map((d) => (
            <li key={d.book.slug} className="flex items-center justify-between gap-3 py-2 text-[12.5px]">
              <Link href={`/offline?book=${encodeURIComponent(d.book.slug)}`} className="truncate text-[#d6d6d6] hover:text-white">
                {d.book.title}
                <span className="ml-2 font-mono text-[10.5px] text-[#666]">{formatBytes(d.bytes)}</span>
              </Link>
              <button
                type="button"
                onClick={async () => {
                  await removeDownload(d.book.slug);
                  setItems((xs) => xs?.filter((x) => x.book.slug !== d.book.slug) ?? null);
                }}
                className="shrink-0 text-[#8a8a8a] hover:text-white"
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}
      <Note text={note} error={error} />
    </Section>
  );
}
