/** Downloads a file politely: identifies itself, times out, and refuses anything huge. */
export type FetchOptions = {
  accept?: string;
  /** Cookies to send, updated with any the server sets. For sites that hand out downloads in two steps. */
  cookies?: Map<string, string>;
};
export type Fetcher = (url: string, opts?: FetchOptions) => Promise<Buffer>;

export class FetchError extends Error {
  constructor(
    message: string,
    /** Worth retrying later (network trouble, 5xx, 429). */
    public retryable: boolean,
  ) {
    super(message);
  }
}

export function createFetcher(userAgent: string, maxBytes = 80 * 1024 * 1024): Fetcher {
  return async (url, opts = {}) => {
    let res: Response;
    try {
      const headers: Record<string, string> = { "user-agent": userAgent, accept: opts.accept ?? "*/*" };
      if (opts.cookies?.size) headers.cookie = [...opts.cookies].map(([k, v]) => `${k}=${v}`).join("; ");
      res = await fetch(url, {
        headers,
        redirect: "follow",
        signal: AbortSignal.timeout(120_000),
      });
    } catch (err) {
      throw new FetchError(`Could not reach ${new URL(url).host}: ${(err as Error).message}`, true);
    }
    if (!res.ok) {
      throw new FetchError(`${url} answered ${res.status}.`, res.status >= 500 || res.status === 429);
    }
    if (opts.cookies) {
      for (const line of res.headers.getSetCookie()) {
        const [pair] = line.split(";");
        const eq = pair!.indexOf("=");
        if (eq > 0) opts.cookies.set(pair!.slice(0, eq).trim(), pair!.slice(eq + 1).trim());
      }
    }
    const length = Number(res.headers.get("content-length") ?? 0);
    if (length > maxBytes) throw new FetchError(`${url} is too large (${length} bytes).`, false);
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length > maxBytes) throw new FetchError(`${url} is too large.`, false);
    return buf;
  };
}
