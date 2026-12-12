import { PLAN_LIMITS } from "@folio/shared";
import type { PublicUser } from "./types";

/** Whether the plan lets this phone keep one more book. Re-downloading a saved book always works. */
export function canDownloadMore(plan: PublicUser["plan"], have: string[], slug: string): boolean {
  const limit = PLAN_LIMITS[plan].downloadBooks;
  return limit === null || have.includes(slug) || have.length < limit;
}

/** Minutes as "1 h 5 min". */
export function hoursAndMinutes(minutes: number): string {
  const m = Math.round(minutes);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  return m % 60 ? `${h} h ${m % 60} min` : `${h} h`;
}

/** Seconds as "m:ss" or "h:mm:ss". */
export function clock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
}
