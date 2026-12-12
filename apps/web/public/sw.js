/*
 * Folio service worker: offline reading.
 *
 * - Downloaded books (chapter text, narration, timings) live in the "folio-books" cache, written by
 *   the page when the reader taps Download. They are served from the cache first: book files never
 *   change once published.
 * - Everything else goes to the network first. Static files the network served are kept so the
 *   offline page still works without a connection.
 * - A page that can't load offline falls back to /offline, which lists downloads and reads them.
 */
const BOOKS = "folio-books-v1";
const STATIC = "folio-static-v1";
const OFFLINE_URL = "/offline";

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keep = new Set([BOOKS, STATIC]);
      for (const key of await caches.keys()) if (key.startsWith("folio-") && !keep.has(key)) await caches.delete(key);
      await self.clients.claim();
    })(),
  );
});

/** Media elements ask for byte ranges; answer them from a cached full response. */
async function ranged(request, response) {
  const range = request.headers.get("range");
  if (!range) return response;
  const m = /bytes=(\d*)-(\d*)/.exec(range);
  if (!m) return response;
  const blob = await response.blob();
  const size = blob.size;
  const start = m[1] ? Number(m[1]) : size - Number(m[2]);
  const end = m[1] && m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
  if (start >= size || start > end) return new Response(null, { status: 416, headers: { "content-range": `bytes */${size}` } });
  return new Response(blob.slice(start, end + 1), {
    status: 206,
    headers: {
      "content-type": response.headers.get("content-type") || "application/octet-stream",
      "content-range": `bytes ${start}-${end}/${size}`,
      "content-length": String(end - start + 1),
      "accept-ranges": "bytes",
    },
  });
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);

  event.respondWith(
    (async () => {
      const books = await caches.open(BOOKS);
      const hit = await books.match(request.url);
      if (hit) return ranged(request, hit);

      if (request.mode === "navigate") {
        try {
          const res = await fetch(request);
          if (url.origin === self.location.origin && url.pathname === OFFLINE_URL && res.ok) (await caches.open(STATIC)).put(OFFLINE_URL, res.clone());
          return res;
        } catch {
          return (await caches.match(OFFLINE_URL, { ignoreSearch: true })) || new Response("You're offline.", { status: 503, headers: { "content-type": "text/plain" } });
        }
      }

      const isStatic = url.origin === self.location.origin && (url.pathname.startsWith("/_next/static/") || url.pathname === "/icon.svg");
      try {
        const res = await fetch(request);
        if (isStatic && res.ok) (await caches.open(STATIC)).put(request, res.clone());
        return res;
      } catch (err) {
        const cached = isStatic ? await caches.match(request) : null;
        if (cached) return cached;
        throw err;
      }
    })(),
  );
});
