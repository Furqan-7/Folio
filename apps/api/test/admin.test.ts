import { authors, books, chapters } from "@folio/db";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { sessionCookie, setup } from "./helpers";

let t: Awaited<ReturnType<typeof setup>>;
let admin = "";
let reader = "";
let bookId = "";
let authorId = "";

beforeAll(async () => {
  t = await setup();
  const a = await t.app.inject({ method: "POST", url: "/auth/signup", payload: { name: "Admin", email: "admin@example.com", password: "admin password" } });
  await t.makeAdmin("admin@example.com");
  admin = sessionCookie(a);
  const r = await t.app.inject({ method: "POST", url: "/auth/signup", payload: { name: "Reader", email: "reader@example.com", password: "reader password" } });
  reader = sessionCookie(r);

  const [author] = await t.db.insert(authors).values({ name: "Jane Austen", slug: "jane-austen" }).returning();
  authorId = author!.id;
  const [book] = await t.db
    .insert(books)
    .values({
      slug: "pride-and-prejudice",
      title: "Pride and Prejudice",
      authorId,
      source: "standard_ebooks",
      sourceId: "jane-austen/pride-and-prejudice",
      license: "CC0-1.0",
      sourceSaysUsPublicDomain: true,
      chapterCount: 1,
      wordCount: 120,
    })
    .returning();
  bookId = book!.id;
  await t.db.insert(chapters).values({ bookId, number: 1, title: "Chapter 1", textUrl: "http://x/1.html", wordCount: 120 });
});
afterAll(async () => {
  await t.teardown();
});

describe("admin access", () => {
  it("is closed to readers and visitors", async () => {
    expect((await t.app.inject({ method: "GET", url: "/admin/books", headers: { cookie: reader } })).statusCode).toBe(403);
    expect((await t.app.inject({ method: "GET", url: "/admin/books" })).statusCode).toBe(401);
  });

  it("lists books for admins", async () => {
    const res = await t.app.inject({ method: "GET", url: "/admin/books", headers: { cookie: admin } });
    expect(res.statusCode).toBe(200);
    expect(res.json().books[0]).toMatchObject({ title: "Pride and Prejudice", author: "Jane Austen", status: "draft" });
  });
});

describe("publishing follows the rights check", () => {
  it("refuses to publish while the author's death year is unknown", async () => {
    const res = await t.app.inject({ method: "POST", url: `/admin/books/${bookId}/publish`, headers: { cookie: admin } });
    expect(res.statusCode).toBe(422);
    expect(res.json().error).toContain("Death year unknown");
  });

  it("publishes once the death year is set, and the book appears in the library", async () => {
    const a = await t.app.inject({ method: "PATCH", url: `/admin/authors/${authorId}`, headers: { cookie: admin }, payload: { deathYear: 1817 } });
    expect(a.statusCode).toBe(200);
    expect(a.json().author.deathYearSource).toBe("admin");
    const res = await t.app.inject({ method: "POST", url: `/admin/books/${bookId}/publish`, headers: { cookie: admin } });
    expect(res.statusCode).toBe(200);
    expect(res.json().book.status).toBe("published");
    expect(res.json().book.rightsCheck.publishable).toBe(true);
    const lib = await t.app.inject({ method: "GET", url: "/books" });
    expect(lib.json().books.map((b: { slug: string }) => b.slug)).toContain("pride-and-prejudice");
    const detail = await t.app.inject({ method: "GET", url: "/books/pride-and-prejudice" });
    expect(detail.json().chapters).toHaveLength(1);
    expect(detail.json().book.originalFileKey).toBeUndefined();
  });

  it("unpublishes automatically when an edit makes the book fail", async () => {
    const res = await t.app.inject({
      method: "PATCH",
      url: `/admin/books/${bookId}`,
      headers: { cookie: admin },
      payload: { translatorName: "Recent Translator", translatorDeathYear: 1990 },
    });
    expect(res.json().book.status).toBe("unpublished");
    expect(res.json().book.rightsCheck.india.status).toBe("fail");
    await t.app.inject({ method: "PATCH", url: `/admin/books/${bookId}`, headers: { cookie: admin }, payload: { translatorName: null, translatorDeathYear: null } });
  });

  it("takes a book down and keeps it down", async () => {
    await t.app.inject({ method: "POST", url: `/admin/books/${bookId}/publish`, headers: { cookie: admin } });
    const res = await t.app.inject({ method: "POST", url: `/admin/books/${bookId}/takedown`, headers: { cookie: admin }, payload: { reason: "Rights holder report #1" } });
    expect(res.json().book.status).toBe("taken_down");
    expect(res.json().book.rightsNotes).toContain("Rights holder report #1");
    expect((await t.app.inject({ method: "GET", url: "/books/pride-and-prejudice" })).statusCode).toBe(404);
    const again = await t.app.inject({ method: "POST", url: `/admin/books/${bookId}/publish`, headers: { cookie: admin } });
    expect(again.statusCode).toBe(422);
  });
});

describe("covers", () => {
  it("accepts a real PNG and rejects a disguised file", async () => {
    const png = Buffer.from(
      "89504e470d0a1a0a0000000d4948445200000001000000010806000000" + "1f15c4890000000d49444154789c6360000002000154a24f5d0000000049454e44ae426082",
      "hex",
    );
    const upload = (body: Buffer, type: string) => {
      const boundary = "----folio";
      const payload = Buffer.concat([
        Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="c"\r\nContent-Type: ${type}\r\n\r\n`),
        body,
        Buffer.from(`\r\n--${boundary}--\r\n`),
      ]);
      return t.app.inject({
        method: "POST",
        url: `/admin/books/${bookId}/cover`,
        headers: { cookie: admin, "content-type": `multipart/form-data; boundary=${boundary}` },
        payload,
      });
    };
    const ok = await upload(png, "image/png");
    expect(ok.statusCode).toBe(200);
    const coverUrl: string = ok.json().book.coverUrl;
    expect(coverUrl).toMatch(/^http:\/\/localhost:3000\/api\/files\/books\/.+\.png$/);
    const served = await t.app.inject({ method: "GET", url: coverUrl.replace("http://localhost:3000/api", "") });
    expect(served.statusCode).toBe(200);
    expect(served.headers["content-type"]).toBe("image/png");
    const part = await t.app.inject({ method: "GET", url: coverUrl.replace("http://localhost:3000/api", ""), headers: { range: "bytes=0-7" } });
    expect(part.statusCode).toBe(206);
    expect(part.rawPayload.length).toBe(8);
    expect(part.headers["content-range"]).toBe(`bytes 0-7/${png.length}`);

    const fake = await upload(Buffer.from("<script>alert(1)</script>"), "image/png");
    expect(fake.statusCode).toBe(400);
  });

  it("does not serve files outside the storage folder", async () => {
    const res = await t.app.inject({ method: "GET", url: "/files/..%2F..%2Fetc%2Fpasswd" });
    expect(res.statusCode).toBe(404);
  });
});

describe("imports", () => {
  it("queues a Gutenberg import and refuses books already in the library", async () => {
    const res = await t.app.inject({ method: "POST", url: "/admin/imports", headers: { cookie: admin }, payload: { source: "gutenberg", id: 84 } });
    expect(res.statusCode).toBe(201);
    expect(t.enqueued).toContain(res.json().import.id);
    const dup = await t.app.inject({ method: "POST", url: "/admin/imports", headers: { cookie: admin }, payload: { source: "gutenberg", id: 84 } });
    expect(dup.statusCode).toBe(200);
    expect(dup.json().import.id).toBe(res.json().import.id);
    const exists = await t.app.inject({
      method: "POST",
      url: "/admin/imports",
      headers: { cookie: admin },
      payload: { source: "standard_ebooks", url: "https://standardebooks.org/ebooks/jane-austen/pride-and-prejudice" },
    });
    expect(exists.statusCode).toBe(409);
  });

  it("validates the source", async () => {
    const res = await t.app.inject({
      method: "POST",
      url: "/admin/imports",
      headers: { cookie: admin },
      payload: { source: "standard_ebooks", url: "https://pirate.example/book" },
    });
    expect(res.statusCode).toBe(400);
  });

  it("marks the job failed, not stuck in the queue, when Redis is down, and retries once it is back", async () => {
    t.queueState.down = true;
    const res = await t.app.inject({ method: "POST", url: "/admin/imports", headers: { cookie: admin }, payload: { source: "gutenberg", id: 1661 } });
    t.queueState.down = false;
    expect(res.statusCode).toBe(503);
    const list = (await t.app.inject({ method: "GET", url: "/admin/imports", headers: { cookie: admin } })).json().imports;
    const job = list.find((j: { sourceRef: string }) => j.sourceRef === "1661");
    expect(job.status).toBe("failed");
    expect(job.error).toMatch(/job queue/);
    const retry = await t.app.inject({ method: "POST", url: `/admin/imports/${job.id}/retry`, headers: { cookie: admin } });
    expect(retry.statusCode).toBe(200);
    expect(retry.json().import.status).toBe("queued");
    expect(t.enqueued).toContain(job.id);
  });
});
