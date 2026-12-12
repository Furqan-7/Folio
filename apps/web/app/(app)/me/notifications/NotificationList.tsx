"use client";
import Link from "next/link";
import { useState } from "react";
import { btn } from "../../../components/site/ui";
import { api } from "../../../lib/client";
import type { AppNotification } from "../../../lib/habit";

const KIND_LABEL: Record<AppNotification["kind"], string> = {
  reminder: "Reminder",
  streak_risk: "Streak",
  new_book: "New book",
  badge: "Badge",
  goal: "Goal",
  system: "Folio",
  follow: "Follower",
  club: "Club",
  challenge: "Challenge",
  submission: "Submission",
  billing: "Billing",
};

function ago(iso: string) {
  const s = (Date.now() - Date.parse(iso)) / 1000;
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86_400) return `${Math.floor(s / 3600)} h ago`;
  return new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

export function NotificationList({ initial, unread: initialUnread }: { initial: AppNotification[]; unread: number }) {
  const [items, setItems] = useState(initial);
  const [unread, setUnread] = useState(initialUnread);
  const [more, setMore] = useState(initial.length === 30);
  const [busy, setBusy] = useState(false);

  async function markRead(ids?: string[]) {
    const res = await api("/me/notifications/read", { method: "POST", body: ids ? { ids } : {} });
    if (!res.ok) return;
    const now = new Date().toISOString();
    setItems((xs) => xs.map((x) => (!ids || ids.includes(x.id) ? { ...x, readAt: x.readAt ?? now } : x)));
    setUnread((u) => (ids ? Math.max(0, u - ids.length) : 0));
    window.dispatchEvent(new Event("folio:notifications-read"));
  }

  async function loadMore() {
    setBusy(true);
    const before = items.at(-1)?.createdAt;
    const res = await api<{ notifications: AppNotification[] }>(`/me/notifications?limit=30${before ? `&before=${encodeURIComponent(before)}` : ""}`, { method: "GET" });
    setBusy(false);
    if (!res.ok) return;
    setItems((xs) => [...xs, ...res.data.notifications]);
    setMore(res.data.notifications.length === 30);
  }

  if (!items.length) {
    return (
      <div className="mt-10 rounded-[12px] border border-dashed border-[#2b2b2b] px-6 py-10 text-center text-[13px] leading-6 text-[#8a8a8a]">
        Nothing yet. Reminders, badges and new books show up here.
        <br />
        <Link href="/settings#notifications" className="text-white underline decoration-[#444] underline-offset-[3px]">
          Choose what you get
        </Link>
      </div>
    );
  }
  return (
    <div className="mt-10">
      <div className="mb-3 flex items-center justify-between">
        <p className="font-mono text-[10.5px] text-[#666]">{unread ? `${unread} unread` : "All read"}</p>
        <div className="flex items-center gap-4">
          <Link href="/settings#notifications" className="text-[12px] text-[#8a8a8a] hover:text-white">
            Settings
          </Link>
          {unread > 0 && (
            <button type="button" onClick={() => markRead()} className={`${btn.secondary} h-[28px] px-2.5 text-[11px]`}>
              Mark all read
            </button>
          )}
        </div>
      </div>
      <ul className="divide-y divide-[#191919] border-y border-[#191919]">
        {items.map((n) => {
          const body = (
            <>
              <div className="flex items-baseline justify-between gap-3">
                <p className={`text-[13.5px] ${n.readAt ? "text-[#a9a9a9]" : "font-medium text-white"}`}>
                  {!n.readAt && <span className="mr-2 inline-block size-[6px] -translate-y-[2px] rounded-full bg-white" aria-label="Unread" />}
                  {n.title}
                </p>
                <span className="shrink-0 font-mono text-[10px] text-[#666]">
                  {KIND_LABEL[n.kind]} · {ago(n.createdAt)}
                </span>
              </div>
              <p className="mt-1 text-[12.5px] leading-5 text-[#8a8a8a]">{n.body}</p>
            </>
          );
          return (
            <li key={n.id}>
              {n.url ? (
                <Link href={n.url} onClick={() => !n.readAt && void markRead([n.id])} className="block py-4 hover:bg-[#121212]">
                  {body}
                </Link>
              ) : (
                <button type="button" onClick={() => !n.readAt && void markRead([n.id])} className="block w-full py-4 text-left">
                  {body}
                </button>
              )}
            </li>
          );
        })}
      </ul>
      {more && (
        <button type="button" disabled={busy} onClick={loadMore} className={`${btn.secondary} mx-auto mt-6`}>
          {busy ? "Loading…" : "Older"}
        </button>
      )}
    </div>
  );
}
