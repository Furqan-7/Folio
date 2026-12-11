/** Downloads a file politely: identifies itself, times out, and refuses anything huge. */
export type Fetcher = (url: string, opts?: { accept?: string }) => Promise<Buffer>;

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
      res = await fetch(url, {
        headers: { "user-agent": userAgent, accept: opts.accept ?? "*/*" },
        redirect: "follow",
        signal: AbortSignal.timeout(120_000),
      });
    } catch (err) {
      throw new FetchError(`Could not reach ${new URL(url).host}: ${(err as Error).message}`, true);
    }
    if (!res.ok) {
      throw new FetchError(`${url} answered ${res.status}.`, res.status >= 500 || res.status === 429);
    }
    const length = Number(res.headers.get("content-length") ?? 0);
    if (length > maxBytes) throw new FetchError(`${url} is too large (${length} bytes).`, false);
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length > maxBytes) throw new FetchError(`${url} is too large.`, false);
    return buf;
  };
}
