export type ApiResult<T> =
  | { ok: true; data: T }
  | { ok: false; status: number; error: string; fields: Record<string, string> };

/** Calls the API through this site's /api proxy, so session cookies stay first-party. */
export async function api<T = { ok: true }>(
  path: string,
  { method = "POST", body }: { method?: string; body?: unknown | FormData } = {},
): Promise<ApiResult<T>> {
  const isForm = typeof FormData !== "undefined" && body instanceof FormData;
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method,
      credentials: "same-origin",
      headers: body === undefined || isForm ? undefined : { "content-type": "application/json" },
      body: body === undefined ? undefined : isForm ? body : JSON.stringify(body),
    });
  } catch {
    return { ok: false, status: 0, error: "Could not reach Folio. Check your connection and try again.", fields: {} };
  }
  const json = (await res.json().catch(() => null)) as (T & { error?: string; fields?: Record<string, string> }) | null;
  if (!res.ok) {
    return {
      ok: false,
      status: res.status,
      error: json?.error ?? (res.status >= 500 ? "Something went wrong on our side. Try again in a moment." : "That didn't work."),
      fields: json?.fields ?? {},
    };
  }
  return { ok: true, data: json as T };
}

/** Only same-site paths are allowed as a place to go back to after signing in. */
export function safeNext(next: string | null | undefined, fallback = "/account"): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return fallback;
  return next;
}
