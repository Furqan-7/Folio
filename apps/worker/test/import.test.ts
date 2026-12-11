import { authors, books, chapters, createDb, eq, importJobs, runMigrations } from "@folio/db";
import { createStorage } from "@folio/storage";
import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { runImport, type ImportContext } from "../src/import";
import { FetchError, type Fetcher } from "../src/sources/fetch";
import { gutenbergEpub, gutenbergRdf, standardEbooksEpub } from "./fixtures";

const BASE = process.env.TEST_DATABASE_URL ?? "postgres://folio:folio@localhost:5432/folio_worker_test";
let ctx: ImportContext;
let storageDir = "";
let end: () => Promise<void>;
const files = new Map<string, Buffer | (() => Buffer)>();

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
  storageDir = await mkdtemp(path.join(tmpdir(), "folio-worker-"));
  const fetcher: Fetcher = async (u) => {
    const f = files.get(u);
    if (!f) throw new FetchError(`${u} answered 404.`, false);
    return typeof f === "function" ? f() : f;
  };
  ctx = {
    db,
    storage: createStorage({ STORAGE_DRIVER: "local", PUBLIC_FILES_URL: "http://cdn.test", LOCAL_STORAGE_DIR: storageDir }),
    fetcher,
    gutenbergMirrorUrl: "https://mirror.test/gutenberg",
    openLibraryLookup: true,
  };
  files.set("https://mirror.test/gutenberg/cache/epub/84/pg84.rdf", Buffer.from(gutenbergRdf()));
  files.set("https://mirror.test/gutenberg/cache/epub/84/pg84-images.epub", await gutenbergEpub());
  files.set(
    "https://standardebooks.org/ebooks/jane-austen/pride-and-prejudice/downloads/jane-austen_pride-and-prejudice.epub",
    await standardEbooksEpub(),
  );
  files.set(
    "https://openlibrary.org/search/authors.json?q=Jane%20Austen&limit=5",
    Buffer.from(JSON.stringify({ docs: [{ name: "Jane Austen", birth_date: "16 December 1775", death_date: "18 July 1817", work_count: 900 }] })),
  );
});
afterAll(async () => {
  await end();
});

async function newJob(source: "gutenberg" | "standard_ebooks", sourceRef: string) {
  const [job] = await ctx.db.insert(importJobs).values({ source, sourceRef }).returning();
  return job!;
}

describe("Gutenberg import", () => {
  it("stores a draft book with chapters, cover and a passing rights check", async () => {
    const job = await newJob("gutenberg", "84");
    const out = await runImport(ctx, job.id);
    expect(out.status).toBe("done");
    const book = await ctx.db.query.books.findFirst({ where: eq(books.id, out.bookId!) });
    expect(book).toMatchObject({
      title: "Frankenstein; Or, The Modern Prometheus",
      slug: "frankenstein-or-the-modern-prometheus",
      status: "draft",
      source: "gutenberg",
      sourceId: "84",
      license: "public-domain",
      chapterCount: 3,
      isPublicDomain: true,
      subjects: ["Science fiction", "Monsters -- Fiction"],
    });
    expect(book!.rightsCheck?.publishable).toBe(true);
    expect(book!.rightsNotes).toContain("Project Gutenberg");
    expect(book!.coverUrl).toMatch(/^http:\/\/cdn\.test\/books\/.+\/covers\/.+\.jpg$/);
    const author = await ctx.db.query.authors.findFirst({ where: eq(authors.id, book!.authorId) });
    expect(author).toMatchObject({ name: "Mary Wollstonecraft Shelley", deathYear: 1851, deathYearSource: "gutenberg" });

    const rows = await ctx.db.select().from(chapters).where(eq(chapters.bookId, book!.id));
    expect(rows.map((r) => r.title).sort()).toEqual(["Chapter 1", "Chapter 2", "Letter 1"]);
    const first = rows.find((r) => r.number === 1)!;
    const html = await readFile(path.join(storageDir, "public", first.textUrl.replace("http://cdn.test/", "")), "utf8");
    expect(html).toContain("To Mrs. Saville");
    const original = await ctx.storage.getPrivate(book!.originalFileKey!);
    expect(original.subarray(0, 2).toString()).toBe("PK");

    const done = await ctx.db.query.importJobs.findFirst({ where: eq(importJobs.id, job.id) });
    expect(done!.status).toBe("done");
    expect(done!.log.map((l) => l.message).join("\n")).toContain("Rights check passed");
  });

  it("refuses books Gutenberg lists as copyrighted", async () => {
    files.set("https://mirror.test/gutenberg/cache/epub/99/pg99.rdf", Buffer.from(gutenbergRdf({ rights: "Copyrighted. Read the copyright notice inside this book for details." })));
    const job = await newJob("gutenberg", "99");
    const out = await runImport(ctx, job.id);
    expect(out.status).toBe("failed");
    expect(out.error).toContain("not public domain in the US");
  });

  it("imports but blocks a translation whose translator died too recently for India", async () => {
    files.set("https://mirror.test/gutenberg/cache/epub/77/pg77.rdf", Buffer.from(gutenbergRdf({ translator: { name: "Late, Translator", death: "1975" } })));
    files.set("https://mirror.test/gutenberg/cache/epub/77/pg77-images.epub", await gutenbergEpub());
    const job = await newJob("gutenberg", "77");
    const out = await runImport(ctx, job.id);
    expect(out.status).toBe("done");
    const book = await ctx.db.query.books.findFirst({ where: eq(books.id, out.bookId!) });
    expect(book!.slug).toBe("frankenstein-or-the-modern-prometheus-mary-wollstonecraft-shelley");
    expect(book!.translatorName).toBe("Translator Late");
    expect(book!.rightsCheck?.publishable).toBe(false);
    expect(book!.rightsCheck?.india.reason).toContain("until the end of 2035");
  });

  it("retries network failures until the last attempt", async () => {
    files.set("https://mirror.test/gutenberg/cache/epub/55/pg55.rdf", () => {
      throw new FetchError("Could not reach mirror.test: timeout", true);
    });
    const job = await newJob("gutenberg", "55");
    expect((await runImport(ctx, job.id, false)).status).toBe("retry");
    expect((await ctx.db.query.importJobs.findFirst({ where: eq(importJobs.id, job.id) }))!.status).toBe("queued");
    expect((await runImport(ctx, job.id, true)).status).toBe("failed");
  });
});

describe("Standard Ebooks import", () => {
  it("records CC0, looks up the death year in Open Library, and passes", async () => {
    const job = await newJob("standard_ebooks", "https://standardebooks.org/ebooks/jane-austen/pride-and-prejudice");
    const out = await runImport(ctx, job.id);
    expect(out.status).toBe("done");
    const book = await ctx.db.query.books.findFirst({ where: eq(books.id, out.bookId!) });
    expect(book).toMatchObject({ license: "CC0-1.0", sourceId: "jane-austen/pride-and-prejudice", chapterCount: 2, language: "en-GB" });
    expect(book!.rightsCheck?.publishable).toBe(true);
    const author = await ctx.db.query.authors.findFirst({ where: eq(authors.id, book!.authorId) });
    expect(author).toMatchObject({ deathYear: 1817, birthYear: 1775, deathYearSource: "openlibrary" });
  });

  it("refuses to import the same edition twice, before downloading it", async () => {
    let downloads = 0;
    const url = "https://standardebooks.org/ebooks/jane-austen/pride-and-prejudice/downloads/jane-austen_pride-and-prejudice.epub";
    const original = files.get(url)!;
    files.set(url, () => {
      downloads++;
      return original as Buffer;
    });
    const job = await newJob("standard_ebooks", "https://standardebooks.org/ebooks/jane-austen/pride-and-prejudice");
    const out = await runImport(ctx, job.id);
    expect(out.status).toBe("failed");
    expect(out.error).toContain("Already in the library");
    expect(downloads).toBe(0);
  });
});
