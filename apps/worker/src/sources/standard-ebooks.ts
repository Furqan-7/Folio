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
