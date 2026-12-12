import type { Llm } from "@folio/ai";
import { aiJobs, authors, books, bookSubmissions, chapters, createDb, eq, notifications, runMigrations, users } from "@folio/db";
import type { SubmissionChecks } from "@folio/shared";
import { createStorage } from "@folio/storage";
import { mkdtemp } from "node:fs/promises";
import net from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { FetchError, type Fetcher } from "../src/sources/fetch";
import { runSubmissionCheck, type SubmissionContext } from "../src/submissions/check";
import { runSubmissionImport } from "../src/submissions/import";
import { parsePdf } from "../src/submissions/pdf";
import { standardEbooksEpub } from "./fixtures";
import { makePdf } from "./pdf-fixture";

const BASE = (process.env.TEST_DATABASE_URL ?? "postgres://folio:folio@localhost:5432/folio_worker_test").replace(/\/[^/]+$/, "/folio_worker_sub_test");
let ctx: SubmissionContext & { enqueue: { ai(id: string): Promise<void>; audio(id: string): Promise<void>; newBook(id: string): Promise<void> } };
let end: () => Promise<void>;
let userId = "";
const files = new Map<string, Buffer>();
const sent: { to: string; subject: string; text: string }[] = [];
const queued = { ai: [] as string[], audio: [] as string[], newBook: [] as string[] };
const scan = { flagged: false, categories: [] as string[], reason: "Ordinary fiction." };

/** Text with real sentences, laid out as PDF lines of about twelve words. */
function lines(words: number, seed = "garden") {
  const out: string[] = [];
  let line: string[] = [];
  for (let i = 0; i < words; i++) {
    line.push(i % 9 === 8 ? `${seed}${i}.` : `${seed}${i}`);
    if (line.length === 12) {
      out.push(line.join(" "));
      line = [];
    }
  }
  if (line.length) out.push(`${line.join(" ")}.`);
  return out;
}
const bookPdf = (words = 1600) => makePdf([["CHAPTER I", ...lines(words / 2).slice(0, 50)], lines(words / 2).slice(50), ["CHAPTER II", ...lines(words / 2, "robin")]]);

async function submission(over: Partial<typeof bookSubmissions.$inferInsert> & { data?: Buffer } = {}) {
  const { data = bookPdf(), ...rest } = over;
  const key = `submissions/${userId}/${Math.random().toString(36).slice(2)}.${rest.fileType ?? "pdf"}`;
  await ctx.storage.putPrivate(key, data, "application/pdf");
  const [row] = await ctx.db
    .insert(bookSubmissions)
    .values({
      userId,
      fileUrl: key,
      fileType: "pdf",
      title: "The Secret Garden",
      author: "Frances Hodgson Burnett",
      rightsType: "public_domain",
      rightsDetails: { type: "public_domain", publicationYear: 1911, authorDeathYear: 1924 },
      ...rest,
    })
    .returning();
  return row!;
}
const reload = (id: string) => ctx.db.query.bookSubmissions.findFirst({ where: eq(bookSubmissions.id, id) }).then((r) => r!);
const check = (r: { checkResults: SubmissionChecks | null }, key: string) => r.checkResults!.checks.find((c) => c.key === key)!;

beforeAll(async () => {
  const url = new URL(BASE);
  const adminUrl = new URL(BASE);
  adminUrl.pathname = "/postgres";
  const admin = createDb(adminUrl.toString(), { max: 1 }).client;
  await admin.unsafe(`DROP DATABASE IF EXISTS "${url.pathname.slice(1)}" WITH (FORCE)`);
  await admin.unsafe(`CREATE DATABASE "${url.pathname.slice(1)}"`);
  await admin.end();
  const { db, client } = createDb(BASE, { max: 4 });
  await runMigrations(db);
  end = () => client.end();
  const fetcher: Fetcher = async (u) => {
    const f = files.get(u);
    if (!f) throw new FetchError(`${u} answered 404.`, false);
    return f;
  };
  const llm: Llm = {
    name: "Fake",
    async text() {
      throw new Error("unused");
    },
    async json() {
      return { data: scan as never, usage: { inputTokens: 1, outputTokens: 1 } };
    },
  };
  ctx = {
    db,
    storage: createStorage({ STORAGE_DRIVER: "local", PUBLIC_FILES_URL: "http://cdn.test", LOCAL_STORAGE_DIR: await mkdtemp(path.join(tmpdir(), "folio-sub-")) }),
    fetcher,
    openLibraryLookup: true,
    llm,
    clamav: null,
    mailer: { send: async (m) => void sent.push(m) },
    webUrl: "http://web.test",
    enqueue: {
      ai: async (id) => void queued.ai.push(id),
      audio: async (id) => void queued.audio.push(id),
      newBook: async (id) => void queued.newBook.push(id),
    },
  };
  const [u] = await db.insert(users).values({ name: "Uma Writer", email: "uma@example.com", emailVerifiedAt: new Date() }).returning();
  userId = u!.id;
  const author = (name: string, death: string) =>
    Buffer.from(JSON.stringify({ docs: [{ name, birth_date: "1849", death_date: death, work_count: 300 }] }));
  files.set("https://openlibrary.org/search/authors.json?q=Frances%20Hodgson%20Burnett&limit=5", author("Frances Hodgson Burnett", "29 October 1924"));
  files.set("https://openlibrary.org/search/authors.json?q=Late%20Writer&limit=5", author("Late Writer", "1970"));
  files.set("https://openlibrary.org/isbn/9780141321066.json", Buffer.from(JSON.stringify({ title: "The Secret Garden", publish_date: "2011" })));
});
afterAll(async () => {
  await end();
});

describe("reading PDFs", () => {
  it("splits on chapter headings, joins lines into paragraphs and drops page numbers", async () => {
    const pdf = makePdf([["CHAPTER I", "There is no one left.", "Mary Lennox was sent to Misselthwaite Manor to live with her", "uncle; everybody said she was the most disagreeable-looking child", "ever seen."], ["2", "CHAPTER II", "Mistress Mary quite contrary."]], { title: "The Secret Garden" });
    const p = await parsePdf(pdf);
    expect(p).toMatchObject({ title: "The Secret Garden", pages: 2, emptyPages: 0 });
    expect(p.chapters.map((c) => c.title)).toEqual(["CHAPTER I", "CHAPTER II"]);
    expect(p.chapters[0]!.html).toContain("<p>There is no one left.</p>");
    expect(p.chapters[0]!.html).toContain("<p>Mary Lennox was sent to Misselthwaite Manor to live with her uncle; everybody said she was the most disagreeable-looking child ever seen.</p>");
    expect(p.chapters[1]!.html).not.toMatch(/>2</);
  });

  it("counts pages without text, as in a scan", async () => {
    const p = await parsePdf(makePdf([[], [], ["Only words here and nothing else at all."]]));
    expect(p.emptyPages).toBe(2);
  });
});

describe("automatic checks", () => {
  it("passes a public domain PDF to review, with the evidence", async () => {
    const sub = await submission({ isbn: "9780141321066" });
    expect(await runSubmissionCheck(ctx, sub.id)).toEqual({ status: "in_review" });
    const r = await reload(sub.id);
    expect(r.status).toBe("in_review");
    expect(check(r, "file")).toMatchObject({ status: "pass" });
    expect(check(r, "file").detail).toMatch(/^PDF, 3 pages, 2 chapters, 1,6\d\d words\./);
    expect(check(r, "virus")).toMatchObject({ status: "not_run" });
    expect(check(r, "duplicate")).toMatchObject({ status: "pass" });
    // Passes the rules, but an ISBN is a modern edition: the admin is warned.
    expect(check(r, "rights").status).toBe("warn");
    expect(check(r, "rights").detail).toMatch(/died in 1924.*ISBN 9780141321066 is “The Secret Garden” \(2011\).*modern edition/s);
    expect(check(r, "content")).toMatchObject({ status: "pass" });
    expect(check(r, "quality")).toMatchObject({ status: "pass" });
    const note = await ctx.db.query.notifications.findFirst({ where: eq(notifications.userId, userId) });
    expect(note).toMatchObject({ kind: "submission", title: "“The Secret Garden” is waiting for review", url: `/submissions/${sub.id}` });
    expect(sent.at(-1)).toMatchObject({ to: "uma@example.com", subject: '"The Secret Garden" is waiting for review' });
  });

  it("rejects at once when the declared dates fail India or US rules", async () => {
    const sub = await submission({ title: "Late Book", rightsDetails: { type: "public_domain", publicationYear: 1950, authorDeathYear: 1990 } });
    expect(await runSubmissionCheck(ctx, sub.id)).toEqual({ status: "rejected" });
    const r = await reload(sub.id);
    expect(r.rejectReason).toMatch(/^Copyright: Not public domain in both India and the US\./);
    expect(r.rejectReason).toMatch(/protected in India until the end of 2050/);
    expect(sent.at(-1)!.subject).toBe('"Late Book" wasn\'t accepted');
  });

  it("rejects when Open Library contradicts the declared death year", async () => {
    const sub = await submission({ title: "Some Book", author: "Late Writer", rightsDetails: { type: "public_domain", publicationYear: 1920, authorDeathYear: 1920 } });
    await runSubmissionCheck(ctx, sub.id);
    const r = await reload(sub.id);
    expect(r.status).toBe("rejected");
    expect(r.rejectReason).toMatch(/Open Library records Late Writer's death as 1970, not 1920/);
  });

  it("rejects a file that won't open, and flags thin or scanned ones for review", async () => {
    const broken = await submission({ title: "Broken", data: Buffer.from("%PDF-1.4 this is not really a pdf") });
    await runSubmissionCheck(ctx, broken.id);
    expect(await reload(broken.id)).toMatchObject({ status: "rejected" });
    expect((await reload(broken.id)).rejectReason).toMatch(/^File opens: The PDF couldn't be opened/);

    const thin = await submission({ title: "Thin", data: makePdf([lines(200)]) });
    await runSubmissionCheck(ctx, thin.id);
    const t = await reload(thin.id);
    expect(t.status).toBe("in_review");
    expect(check(t, "quality")).toMatchObject({ status: "fail" });
    expect(check(t, "quality").detail).toMatch(/Only 200 words/);
  });

  it("flags a book already in the library and content the scan doesn't like", async () => {
    const [austen] = await ctx.db.insert(authors).values({ name: "Jane Austen", slug: "jane-austen", deathYear: 1817 }).returning();
    await ctx.db.insert(books).values({ slug: "emma", title: "Emma", authorId: austen!.id, source: "gutenberg", sourceId: "158", license: "public-domain", status: "published" });
    scan.flagged = true;
    scan.categories = ["sexual"];
    scan.reason = "Explicit scenes in the middle sample.";
    const sub = await submission({ title: "EMMA!", author: "Jane  Austen", rightsDetails: { type: "public_domain", publicationYear: 1815, authorDeathYear: 1817 } });
    await runSubmissionCheck(ctx, sub.id);
    scan.flagged = false;
    scan.categories = [];
    const r = await reload(sub.id);
    expect(r.status).toBe("in_review");
    expect(check(r, "duplicate")).toMatchObject({ status: "fail" });
    expect(check(r, "duplicate").detail).toMatch(/“Emma” by this author is already in the library/);
    expect(check(r, "content")).toEqual({ key: "content", status: "warn", detail: "Flagged (sexual): Explicit scenes in the middle sample." });
  });

  it("scans with ClamAV when one is set up, and rejects what it finds", async () => {
    let answer = "stream: Eicar-Test-Signature FOUND\0";
    const server = net.createServer((sock) => {
      let got = Buffer.alloc(0);
      sock.on("data", (d) => {
        got = Buffer.concat([got, d]);
        if (got.subarray(-4).equals(Buffer.alloc(4))) sock.end(answer);
      });
    });
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
    ctx.clamav = { host: "127.0.0.1", port: (server.address() as net.AddressInfo).port };
    try {
      const bad = await submission({ title: "Infected" });
      await runSubmissionCheck(ctx, bad.id);
      expect(await reload(bad.id)).toMatchObject({ status: "rejected", rejectReason: "Virus scan: ClamAV found Eicar-Test-Signature." });
      answer = "stream: OK\0";
      const ok = await submission({ title: "Clean" });
      await runSubmissionCheck(ctx, ok.id);
      expect(check(await reload(ok.id), "virus")).toMatchObject({ status: "pass" });
    } finally {
      ctx.clamav = null;
      server.close();
    }
  });

  it("reads EPUB submissions", async () => {
    const sub = await submission({ title: "Pride and Prejudice", author: "Jane Austen", fileType: "epub", data: await standardEbooksEpub(), rightsDetails: { type: "public_domain", publicationYear: 1813, authorDeathYear: 1817 } });
    await runSubmissionCheck(ctx, sub.id);
    const r = await reload(sub.id);
    expect(check(r, "file")).toMatchObject({ status: "pass" });
    expect(check(r, "file").detail).toMatch(/^EPUB, \d+ chapters/);
  });
});

describe("importing an approved submission", () => {
  it("adds the book, credits the uploader, publishes it and queues what the reviewer asked for", async () => {
    const sub = await submission({ title: "A Little Princess", genreIds: [], description: "Sara Crewe at Miss Minchin's." });
    await ctx.db.update(bookSubmissions).set({ status: "approved" }).where(eq(bookSubmissions.id, sub.id));
    const out = await runSubmissionImport(ctx, { kind: "import", submissionId: sub.id, summaries: true, voiceId: "openai-nova" });
    expect(out.status).toBe("done");
    const book = await ctx.db.query.books.findFirst({ where: eq(books.id, out.bookId!) });
    expect(book).toMatchObject({
      title: "A Little Princess",
      slug: "a-little-princess",
      status: "published",
      source: "submission",
      sourceId: sub.id,
      license: "public-domain",
      publicationYear: 1911,
      addedByUserId: userId,
      description: "Sara Crewe at Miss Minchin's.",
      chapterCount: 2,
    });
    expect(book!.rightsCheck?.publishable).toBe(true);
    expect(await ctx.db.$count(chapters, eq(chapters.bookId, book!.id))).toBe(2);
    const author = await ctx.db.query.authors.findFirst({ where: eq(authors.id, book!.authorId) });
    expect(author).toMatchObject({ deathYear: 1924, deathYearSource: "submission" });
    expect((await reload(sub.id)).bookId).toBe(book!.id);
    expect(queued.newBook).toContain(book!.id);
    expect((await ctx.db.query.aiJobs.findMany({ where: eq(aiJobs.bookId, book!.id) })).map((j) => j.kind).sort()).toEqual(["index", "summaries"]);
    expect(queued.ai).toHaveLength(2);
    expect(queued.audio).toHaveLength(1);
    expect(sent.at(-1)!.subject).toBe('"A Little Princess" is in the library');
    // Running it twice does nothing.
    expect(await runSubmissionImport(ctx, { kind: "import", submissionId: sub.id, summaries: false, voiceId: null })).toEqual({ status: "done", bookId: book!.id });
  });

  it("publishes an author's own book and a CC0 book on their licenses", async () => {
    const own = await submission({ title: "My Novel", author: "Uma Writer", rightsType: "author", rightsDetails: { type: "author" } });
    await ctx.db.update(bookSubmissions).set({ status: "approved" }).where(eq(bookSubmissions.id, own.id));
    const a = await runSubmissionImport(ctx, { kind: "import", submissionId: own.id, summaries: false, voiceId: null });
    const ownBook = await ctx.db.query.books.findFirst({ where: eq(books.id, a.bookId!) });
    expect(ownBook).toMatchObject({ status: "published", license: "author-grant" });
    expect(ownBook!.rightsCheck!.summary).toBe("Shared with the author's permission.");

    const cc0 = await submission({
      title: "Open Book",
      author: "Living Person",
      rightsType: "open_license",
      rightsDetails: { type: "open_license", license: "CC0-1.0", licenseUrl: "https://example.com/license" },
    });
    await ctx.db.update(bookSubmissions).set({ status: "approved" }).where(eq(bookSubmissions.id, cc0.id));
    const c = await runSubmissionImport(ctx, { kind: "import", submissionId: cc0.id, summaries: false, voiceId: null });
    expect(await ctx.db.query.books.findFirst({ where: eq(books.id, c.bookId!) })).toMatchObject({ status: "published", license: "CC0-1.0", licenseUrl: "https://example.com/license" });
  });

  it("won't import a submission that isn't approved", async () => {
    const sub = await submission({ title: "Waiting" });
    expect(await runSubmissionImport(ctx, { kind: "import", submissionId: sub.id, summaries: false, voiceId: null })).toMatchObject({ status: "failed" });
  });
});
