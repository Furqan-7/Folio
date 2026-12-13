import { audioTracks, authors, books, chapters, eq, importJobs } from "@folio/db";
import { createHash } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { sessionCookie, setup } from "./helpers";

let t: Awaited<ReturnType<typeof setup>>;
let admin = "";
let reader = "";
let authorId = "";

const PDF = Buffer.from("%PDF-1.4\n1 0 obj << >> endobj\ntrailer << >>\n%%EOF\n");
const details = { title: "The Lantern Keeper", author: "Edith Hollow", publicationYear: 1902, authorDeathYear: 1931 };

function form(fields: Record<string, unknown>, file: { filename: string; type: string; data: Buffer } | null) {
  const boundary = "----folio-pdf";
  const parts: Buffer[] = [];
  for (const [k, v] of Object.entries(fields)) {
    parts.push(Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="${k}"\r\n\r\n${typeof v === "string" ? v : JSON.stringify(v)}\r\n`));
  }
  if (file) {
    parts.push(Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${file.filename}"\r\nContent-Type: ${file.type}\r\n\r\n`), file.data, Buffer.from("\r\n"));
  }
  parts.push(Buffer.from(`--${boundary}--\r\n`));
  return { payload: Buffer.concat(parts), headers: { "content-type": `multipart/form-data; boundary=${boundary}` } };
}

const upload = (cookie: string, d: unknown = details, file: Buffer | null = PDF, filename = "the-lantern-keeper.pdf") => {
  const f = form({ details: d }, file ? { filename, type: "application/pdf", data: file } : null);
  return t.app.inject({ method: "POST", url: "/admin/imports/pdf", payload: f.payload, headers: { ...f.headers, cookie } });
};

const para = (n: number, word: string) => `<p>${Array.from({ length: n }, () => word).join(" ")}</p>`;

/** A converted draft, as the worker leaves it: one HTML file per chapter. */
async function draftBook(slug: string, texts: { title: string; html: string }[], over: Partial<typeof books.$inferInsert> = {}) {
  const [book] = await t.db
    .insert(books)
    .values({ slug, title: slug, authorId, source: "pdf", sourceId: createHash("sha256").update(slug).digest("hex"), license: "public-domain", ...over })
    .returning();
  for (const [i, c] of texts.entries()) {
    const textUrl = await t.storage.putPublic(`books/${book!.id}/run/chapters/${i + 1}.html`, c.html, "text/html");
    await t.db.insert(chapters).values({ bookId: book!.id, number: i + 1, title: c.title, textUrl, wordCount: c.html.split(/\s+/).length });
  }
  return book!.id;
}

async function chapterList(bookId: string) {
  const res = await t.app.inject({ method: "GET", url: `/admin/books/${bookId}/preview`, headers: { cookie: admin } });
  expect(res.statusCode).toBe(200);
  return res.json().chapters as { id: string; number: number; title: string; wordCount: number }[];
}

async function chapterText(bookId: string, chapterId: string) {
  const res = await t.app.inject({ method: "GET", url: `/admin/books/${bookId}/chapters/${chapterId}`, headers: { cookie: admin } });
  expect(res.statusCode).toBe(200);
  return res.json() as { blocks: string[]; splittable: boolean };
}

beforeAll(async () => {
  t = await setup();
  const a = await t.app.inject({ method: "POST", url: "/auth/signup", payload: { name: "Admin", email: "admin@example.com", password: "admin password" } });
  await t.makeAdmin("admin@example.com");
  admin = sessionCookie(a);
  reader = sessionCookie(await t.app.inject({ method: "POST", url: "/auth/signup", payload: { name: "Reader", email: "reader@example.com", password: "reader password" } }));
  const [author] = await t.db.insert(authors).values({ name: "Edith Hollow", slug: "edith-hollow", deathYear: 1931 }).returning();
  authorId = author!.id;
});
afterAll(async () => {
  await t.teardown();
});

describe("uploading PDFs", () => {
  it("is for admins only", async () => {
    expect((await upload(reader)).statusCode).toBe(403);
    expect((await upload("")).statusCode).toBe(401);
  });

  it("stores the PDF privately and queues one conversion", async () => {
    const res = await upload(admin);
    expect(res.statusCode).toBe(201);
    const job = res.json().import;
    expect(job).toMatchObject({ source: "pdf", sourceRef: "the-lantern-keeper.pdf", status: "queued", details: { title: "The Lantern Keeper", author: "Edith Hollow", language: "en", publicationYear: 1902, authorDeathYear: 1931 } });
    expect(t.enqueued).toContain(job.id);
    expect(job.fileHash).toBe(createHash("sha256").update(PDF).digest("hex"));
    expect((await t.storage.getPrivate(job.fileKey)).equals(PDF)).toBe(true);
  });

  it("doesn't queue the same file twice while it converts", async () => {
    const before = t.enqueued.length;
    const res = await upload(admin);
    expect(res.statusCode).toBe(200);
    expect(res.json().duplicate).toBe(true);
    expect(t.enqueued.length).toBe(before);
  });

  it("refuses a file already in the library, pointing to the book", async () => {
    const hash = createHash("sha256").update(PDF).digest("hex");
    await t.db.update(importJobs).set({ status: "done" }).where(eq(importJobs.fileHash, hash));
    const [book] = await t.db.insert(books).values({ slug: "lantern", title: "The Lantern Keeper", authorId, source: "pdf", sourceId: hash, license: "public-domain" }).returning();
    const res = await upload(admin);
    expect(res.statusCode).toBe(409);
    expect(res.json().fields.bookId).toBe(book!.id);
    await t.db.delete(books).where(eq(books.id, book!.id));
  });

  it("refuses files that aren't PDFs, and missing details", async () => {
    const notPdf = await upload(admin, details, Buffer.from("PK\u0003\u0004 not a pdf"), "book.pdf");
    expect(notPdf.statusCode).toBe(400);
    expect(notPdf.json().fields.file).toBeTruthy();
    expect((await upload(admin, details, null)).statusCode).toBe(400);
    const bad = await upload(admin, { title: "", author: "Someone" }, Buffer.from("%PDF-1.4 other"));
    expect(bad.statusCode).toBe(400);
    expect(bad.json().fields.title).toBeTruthy();
  });

  it("marks the import failed when the queue is down", async () => {
    t.queueState.down = true;
    const res = await upload(admin, details, Buffer.from("%PDF-1.4 queue down"));
    t.queueState.down = false;
    expect(res.statusCode).toBe(503);
    const job = await t.db.query.importJobs.findFirst({ where: eq(importJobs.sourceRef, "the-lantern-keeper.pdf"), orderBy: (j, { desc }) => desc(j.createdAt) });
    expect(job!.status).toBe("failed");
  });
});

describe("the original PDF", () => {
  it("is served to admins only, inline", async () => {
    await t.storage.putPrivate("imports/pdf/orig.pdf", PDF, "application/pdf");
    const id = await draftBook("with-original", [{ title: "One", html: `<h2>One</h2>\n${para(10, "word")}` }], { originalFileKey: "imports/pdf/orig.pdf" });
    const res = await t.app.inject({ method: "GET", url: `/admin/books/${id}/original`, headers: { cookie: admin } });
    expect(res.statusCode).toBe(200);
    expect(res.headers["content-type"]).toBe("application/pdf");
    expect(res.headers["content-disposition"]).toMatch(/^inline/);
    expect(res.rawPayload.equals(PDF)).toBe(true);
    expect((await t.app.inject({ method: "GET", url: `/admin/books/${id}/original`, headers: { cookie: reader } })).statusCode).toBe(403);
  });
});

describe("fixing a conversion", () => {
  it("previews chapters with the import's report", async () => {
    const id = await draftBook("preview", [{ title: "Opening", html: para(5, "intro") }]);
    await t.db.insert(importJobs).values({ source: "pdf", sourceRef: "preview.pdf", bookId: id, status: "done", report: { pages: 3, emptyPages: 0, chapters: 1, words: 5, headingsFound: false, shortChapters: 1, warnings: [] } });
    const res = await t.app.inject({ method: "GET", url: `/admin/books/${id}/preview`, headers: { cookie: admin } });
    expect(res.json()).toMatchObject({ locked: null, import: { report: { pages: 3, headingsFound: false } }, chapters: [{ title: "Opening", number: 1 }] });
    expect(res.json().chapters[0].textUrl).toBeUndefined();
  });

  it("splits a chapter where a new one starts, and renumbers the rest", async () => {
    const id = await draftBook("split", [
      { title: "Part 1", html: `<h2>Part 1</h2>\n${para(20, "alpha")}\n<h2>CHAPTER II</h2>\n${para(30, "beta")}` },
      { title: "Part 2", html: `<h2>Part 2</h2>\n${para(25, "gamma")}` },
    ]);
    const [first] = await chapterList(id);
    const text = await chapterText(id, first!.id);
    expect(text.splittable).toBe(true);
    expect(text.blocks).toHaveLength(4);

    const res = await t.app.inject({ method: "POST", url: `/admin/books/${id}/chapters/${first!.id}/split`, headers: { cookie: admin }, payload: { at: 2, title: "CHAPTER II" } });
    expect(res.statusCode).toBe(200);
    const list = await chapterList(id);
    expect(list.map((c) => [c.number, c.title])).toEqual([
      [1, "Part 1"],
      [2, "CHAPTER II"],
      [3, "Part 2"],
    ]);
    expect(list[0]!.wordCount).toBe(22);
    const second = await chapterText(id, list[1]!.id);
    expect(second.blocks[0]).toBe("<h2>CHAPTER II</h2>");
    expect(second.blocks.join("")).toContain("beta");
    expect(second.blocks.join("")).not.toContain("alpha");
    const book = await t.db.query.books.findFirst({ where: eq(books.id, id) });
    expect(book!.chapterCount).toBe(3);

    const bad = await t.app.inject({ method: "POST", url: `/admin/books/${id}/chapters/${first!.id}/split`, headers: { cookie: admin }, payload: { at: 40, title: "Nope" } });
    expect(bad.statusCode).toBe(400);
  });

  it("renames a chapter and its heading", async () => {
    const id = await draftBook("rename", [{ title: "CHAPTER I", html: `<h2>CHAPTER I</h2>\n${para(8, "delta")}` }]);
    const [c] = await chapterList(id);
    const res = await t.app.inject({ method: "PATCH", url: `/admin/books/${id}/chapters/${c!.id}`, headers: { cookie: admin }, payload: { title: "I. The Road Home" } });
    expect(res.statusCode).toBe(200);
    expect((await chapterList(id))[0]!.title).toBe("I. The Road Home");
    expect((await chapterText(id, c!.id)).blocks[0]).toBe("<h2>I. The Road Home</h2>");
  });

  it("joins a chapter onto the one before, dropping a made-up part heading", async () => {
    const id = await draftBook("merge", [
      { title: "CHAPTER I", html: `<h2>CHAPTER I</h2>\n${para(10, "eps")}` },
      { title: "Part 2", html: `<h2>Part 2</h2>\n${para(10, "zeta")}` },
      { title: "CHAPTER II", html: `<h2>CHAPTER II</h2>\n${para(10, "eta")}` },
    ]);
    const [, second] = await chapterList(id);
    const res = await t.app.inject({ method: "POST", url: `/admin/books/${id}/chapters/${second!.id}/merge`, headers: { cookie: admin } });
    expect(res.statusCode).toBe(200);
    const list = await chapterList(id);
    expect(list.map((c) => [c.number, c.title])).toEqual([
      [1, "CHAPTER I"],
      [2, "CHAPTER II"],
    ]);
    const merged = (await chapterText(id, list[0]!.id)).blocks.join("\n");
    expect(merged).toContain("zeta");
    expect(merged).not.toContain("Part 2");
    const first = await t.app.inject({ method: "POST", url: `/admin/books/${id}/chapters/${list[0]!.id}/merge`, headers: { cookie: admin } });
    expect(first.statusCode).toBe(400);
  });

  it("removes a chapter but never the last one", async () => {
    const id = await draftBook("remove", [
      { title: "Contents", html: `<h2>Contents</h2>\n<p>Chapter I ... 1</p>` },
      { title: "CHAPTER I", html: `<h2>CHAPTER I</h2>\n${para(10, "theta")}` },
    ]);
    const [contents] = await chapterList(id);
    expect((await t.app.inject({ method: "DELETE", url: `/admin/books/${id}/chapters/${contents!.id}`, headers: { cookie: admin } })).statusCode).toBe(200);
    const list = await chapterList(id);
    expect(list.map((c) => [c.number, c.title])).toEqual([[1, "CHAPTER I"]]);
    expect((await t.app.inject({ method: "DELETE", url: `/admin/books/${id}/chapters/${list[0]!.id}`, headers: { cookie: admin } })).statusCode).toBe(400);
  });

  it("only allows renaming once a book has been published, and leaves its text alone", async () => {
    const id = await draftBook(
      "published",
      [
        { title: "CHAPTER I", html: `<h2>CHAPTER I</h2>\n${para(10, "iota")}\n${para(10, "kappa")}` },
        { title: "CHAPTER II", html: `<h2>CHAPTER II</h2>\n${para(10, "lambda")}` },
      ],
      { status: "published", publishedAt: new Date() },
    );
    const [c1, c2] = await chapterList(id);
    const preview = await t.app.inject({ method: "GET", url: `/admin/books/${id}/preview`, headers: { cookie: admin } });
    expect(preview.json().locked).toMatch(/published/);
    for (const r of [
      { method: "POST" as const, url: `/admin/books/${id}/chapters/${c1!.id}/split`, payload: { at: 2, title: "New" } },
      { method: "POST" as const, url: `/admin/books/${id}/chapters/${c2!.id}/merge` },
      { method: "DELETE" as const, url: `/admin/books/${id}/chapters/${c2!.id}` },
    ]) {
      expect((await t.app.inject({ ...r, headers: { cookie: admin } })).statusCode).toBe(409);
    }
    const rename = await t.app.inject({ method: "PATCH", url: `/admin/books/${id}/chapters/${c1!.id}`, headers: { cookie: admin }, payload: { title: "Chapter One" } });
    expect(rename.statusCode).toBe(200);
    expect((await chapterText(id, c1!.id)).blocks[0]).toBe("<h2>CHAPTER I</h2>");
  });

  it("won't restructure a draft that already has narration", async () => {
    const id = await draftBook("narrated", [
      { title: "A", html: `<h2>A</h2>\n${para(5, "mu")}` },
      { title: "B", html: `<h2>B</h2>\n${para(5, "nu")}` },
    ]);
    const [a, b] = await chapterList(id);
    await t.db.insert(audioTracks).values({ chapterId: a!.id, voiceId: "test", audioUrl: "http://x/a.mp3", durationSec: 10 });
    const res = await t.app.inject({ method: "POST", url: `/admin/books/${id}/chapters/${b!.id}/merge`, headers: { cookie: admin } });
    expect(res.statusCode).toBe(409);
    expect(res.json().error).toMatch(/narration/);
  });
});
