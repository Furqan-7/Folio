import type { Fetcher } from "./fetch";

/**
 * Standard Ebooks (https://standardebooks.org). Their own work is released under CC0 and they only
 * publish texts that are public domain in the US. Each book page has a download at a predictable
 * path: /ebooks/{author}/{title}[/{translator}] → downloads/{author}_{title}[_{translator}].epub
 *
 * Only single books are fetched, by URL, when an admin asks. Their full catalog feeds need a
 * Patrons Circle membership; use those (not crawling) if bulk import is ever needed.
 */
export function standardEbooksSource(bookUrl: string) {
  const url = new URL(bookUrl.replace(/\/+$/, ""));
  if (url.hostname !== "standardebooks.org" || !url.pathname.startsWith("/ebooks/")) {
    throw new Error("Not a Standard Ebooks book URL.");
  }
  const id = url.pathname.replace(/^\/ebooks\//, "");
  const parts = id.split("/");
  if (parts.length < 2 || parts.some((p) => !/^[a-z0-9_-]+$/.test(p))) throw new Error("Not a Standard Ebooks book URL.");
  return {
    sourceId: id,
    sourceUrl: `https://standardebooks.org/ebooks/${id}`,
    epubUrl: `https://standardebooks.org/ebooks/${id}/downloads/${parts.join("_")}.epub`,
    license: "CC0-1.0",
    licenseUrl: "https://creativecommons.org/publicdomain/zero/1.0/",
    sourceSaysUsPublicDomain: true,
  };
}

const isZip = (b: Buffer) => b.length > 4 && b[0] === 0x50 && b[1] === 0x4b;

/**
 * Standard Ebooks first answers a download with a “your download has started” page that sets a
 * cookie and refreshes to the same file with a one-time token. Follow that one step (same file
 * only), the way a browser would.
 */
export async function downloadStandardEbooksEpub(fetcher: Fetcher, epubUrl: string): Promise<Buffer> {
  const cookies = new Map<string, string>();
  const first = await fetcher(epubUrl, { accept: "application/epub+zip", cookies });
  if (isZip(first)) return first;
  const refresh = /<meta[^>]+http-equiv="refresh"[^>]+content="\d+;\s*url=([^"]+)"/i.exec(first.toString("utf8"));
  if (!refresh) throw new Error("Standard Ebooks did not send the EPUB file.");
  const next = new URL(refresh[1]!.replace(/&amp;/g, "&"), epubUrl);
  const want = new URL(epubUrl);
  if (next.origin !== want.origin || next.pathname !== want.pathname) throw new Error("Standard Ebooks pointed the download somewhere unexpected.");
  const second = await fetcher(next.toString(), { accept: "application/epub+zip", cookies });
  if (!isZip(second)) throw new Error("Standard Ebooks did not send the EPUB file.");
  return second;
}
