"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { btn } from "../site/ui";

/**
 * Optional product analytics (PostHog). Nothing loads, and no analytics cookie is set, until the
 * visitor says yes. Without NEXT_PUBLIC_POSTHOG_KEY this renders nothing at all.
 */
const KEY = process.env.NEXT_PUBLIC_POSTHOG_KEY;
const HOST = process.env.NEXT_PUBLIC_POSTHOG_HOST || "https://eu.i.posthog.com";
const CHOICE = "folio.analytics-consent";
export const OPEN_SETTINGS = "folio:cookie-settings";

type Choice = "yes" | "no";
type PostHog = (typeof import("posthog-js"))["default"];
let ph: PostHog | null = null;

async function start() {
  if (!KEY) return;
  if (ph) return ph.opt_in_capturing();
  const { default: posthog } = await import("posthog-js");
  posthog.init(KEY, {
    api_host: HOST,
    persistence: "localStorage+cookie",
    capture_pageview: "history_change",
    autocapture: false,
    disable_session_recording: true,
    disable_surveys: true,
    person_profiles: "identified_only",
    // Paths only: search terms and tokens in query strings stay on the device.
    before_send: (event) => {
      if (!event) return event;
      for (const k of ["$current_url", "$referrer", "$initial_referrer"]) {
        const v = event.properties?.[k];
        if (typeof v === "string") event.properties[k] = v.split("?")[0];
      }
      return event;
    },
  });
  ph = posthog;
}

function stop() {
  if (!ph) return;
  ph.opt_out_capturing();
  ph.reset();
}

export function AnalyticsConsent() {
  const [open, setOpen] = useState(false);
  const [choice, setChoice] = useState<Choice | null>(null);

  useEffect(() => {
    if (!KEY) return;
    const saved = localStorage.getItem(CHOICE) as Choice | null;
    setChoice(saved);
    if (saved === "yes") void start();
    if (!saved) setOpen(true);
    const reopen = () => setOpen(true);
    window.addEventListener(OPEN_SETTINGS, reopen);
    return () => window.removeEventListener(OPEN_SETTINGS, reopen);
  }, []);

  if (!KEY || !open) return null;

  const decide = (c: Choice) => {
    localStorage.setItem(CHOICE, c);
    setChoice(c);
    setOpen(false);
    if (c === "yes") void start();
    else stop();
  };

  return (
    <div role="dialog" aria-label="Analytics cookies" className="fixed bottom-4 left-4 right-4 z-[60] max-w-[400px] rounded-[10px] border border-[#2b2b2b] bg-[#141414] p-5 shadow-[0_24px_70px_-20px_rgba(0,0,0,0.9)] sm:right-auto">
      <p className="text-[14px] font-medium tracking-[-0.01em] text-white">Help us see what works?</p>
      <p className="mt-2 text-[12.5px] leading-5 text-[#a8a8a8]">
        With your OK, Folio uses PostHog to count which pages and features are used. It sets a cookie, and never records what you read, write or
        search for. Saying no changes nothing else.{" "}
        <Link href="/legal/cookies" className="text-[#e8e8e8] underline decoration-[#444] underline-offset-[3px] hover:text-white">
          Cookie policy
        </Link>
      </p>
      {choice && <p className="mt-2 font-mono text-[10.5px] text-[#666]">Now: {choice === "yes" ? "allowed" : "not allowed"}</p>}
      <div className="mt-4 flex gap-2">
        <button type="button" className={btn.primary} onClick={() => decide("yes")}>
          Allow analytics
        </button>
        <button type="button" className={btn.secondary} onClick={() => decide("no")}>
          No thanks
        </button>
      </div>
    </div>
  );
}

/** "Cookie settings" in footers. Only shown when there is something to choose. */
export function CookieSettingsLink({ className, asListItem = false }: { className?: string; asListItem?: boolean }) {
  if (!KEY) return null;
  const button = (
    <button type="button" className={className} onClick={() => window.dispatchEvent(new Event(OPEN_SETTINGS))}>
      Cookie settings
    </button>
  );
  return asListItem ? <li>{button}</li> : button;
}
