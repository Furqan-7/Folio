import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { PublicUser } from "./types";

const API_URL = process.env.API_URL ?? "http://localhost:4000";

/**
 * GET from the API on the server, as the signed-in user: the browser's cookies are passed along.
 * Only reads go through here. Changes are sent from the browser to /api/*, so the API's origin
 * check sees the real page they came from.
 */
export async function apiGet<T>(path: string): Promise<{ status: number; data: T | null }> {
  const jar = await cookies();
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, { headers: { cookie: jar.toString(), accept: "application/json" }, cache: "no-store" });
  } catch {
    return { status: 503, data: null };
  }
  if (!res.ok) return { status: res.status, data: null };
  return { status: res.status, data: (await res.json()) as T };
}

export async function getMe(): Promise<PublicUser | null> {
  const { data } = await apiGet<{ user: PublicUser | null }>("/auth/me");
  return data?.user ?? null;
}

/** For pages that need an account: sends signed-out visitors to sign in and back here after. */
export async function requireMe(here: string): Promise<PublicUser> {
  const me = await getMe();
  if (!me) redirect(`/signin?next=${encodeURIComponent(here)}`);
  return me;
}

export async function requireAdmin(here: string): Promise<PublicUser> {
  const me = await requireMe(here);
  if (me.role !== "admin") redirect("/account?error=admin_only");
  return me;
}

/** GET a public API answer with no cookies, cached for `revalidate` seconds. null if the API can't be reached. */
export async function publicGet<T>(path: string, revalidate = 600): Promise<T | null> {
  try {
    const res = await fetch(`${API_URL}${path}`, { headers: { accept: "application/json" }, next: { revalidate } });
    return res.ok ? ((await res.json()) as T) : null;
  } catch {
    return null;
  }
}
