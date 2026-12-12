import { AiError, type Embedder, type Llm } from "@folio/ai";
import { aiJobs, authors, bookChunks, bookInsights, books, chapters, createDb, eq, runMigrations, summaries } from "@folio/db";
import { createStorage } from "@folio/storage";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { runAi, type AiContext } from "../src/ai/run";

const BASE = process.env.TEST_DATABASE_URL_AI ?? "postgres://folio:folio@localhost:5432/folio_ai_test";
let ctx: AiContext;
let end: () => Promise<void>;
let bookId = "";
const prompts: string[] = [];
let failOn: string | null = null;

const CH1 = "It is a truth universally acknowledged, that a single man in possession of a good fortune, must be in want of a wife. Mr. Bennet lived at Longbourn.";

/** Stands in for Claude: answers each kind of prompt with fixed text and counts tokens. */
const fakeLlm: Llm = {
  name: "Fake",
  async text(req) {
    prompts.push(req.prompt);
    if (failOn && req.prompt.includes(failOn)) throw new AiError("Claude is rate limiting Folio.", true);
    const text = req.prompt.includes("1-minute") ? "A short summary of the whole book." : "A long summary. It follows the book from start to end.";
    return { text, usage: { inputTokens: 100, outputTokens: 20 } };
  },
  async json(req) {
    prompts.push(req.prompt);
    if (failOn && req.prompt.includes(failOn)) throw new AiError("Claude is rate limiting Folio.", true);
    let data: unknown;
    if (req.prompt.includes("<chapter_text>")) {
      const ch2 = req.prompt.includes("Chapter 2 of 2");
      data = {
        // Chapter 1's summary copies the famous first line, so the copying check must flag it.
        summary: ch2 ? "Elizabeth meets Mr. Darcy at a ball." : "The famous opening: a single man in possession of a good fortune, must be in want of a wife.",
        people: ch2 ? [{ name: "Elizabeth", description: "The second Bennet daughter." }, { name: "Mr. Darcy", description: "A proud guest." }] : [{ name: "Mr. Bennet", description: "Father of five daughters." }],
        places: ch2 ? [] : [{ name: "Longbourn", description: "The Bennets' home." }],
      };
    } else if (req.prompt.includes("key takeaways")) {
      data = { takeaways: [{ title: "First impressions mislead", body: "Elizabeth and Darcy both judge too fast." }] };
    } else {
      data = {
        entries: [
          { name: "Mr. Darcy", kind: "character", chapter: 2, description: "A proud guest at the ball." },
          { name: "Mr. Bennet", kind: "character", chapter: 1, description: "Father of five daughters." },
          { name: "Longbourn", kind: "place", chapter: 1, description: "The Bennets' home." },
        ],
      };
    }
    return { data: data as never, usage: { inputTokens: 200, outputTokens: 40 } };
  },
};

const fakeEmbedder: Embedder = {
  name: "Fake",
  model: "fake-1",
  async embed(texts) {
    return { vectors: texts.map((t) => Array.from({ length: 1024 }, (_, i) => (i === t.length % 1024 ? 1 : 0))), tokens: texts.length * 10 };
  },
};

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
  const storage = createStorage({ STORAGE_DRIVER: "local", PUBLIC_FILES_URL: "http://cdn.test", LOCAL_STORAGE_DIR: await mkdtemp(path.join(tmpdir(), "folio-ai-")) });
  ctx = { db, storage, llm: fakeLlm, embedder: fakeEmbedder, tts: {} };
  const [author] = await db.insert(authors).values({ name: "Jane Austen", slug: "jane-austen", deathYear: 1817 }).returning();
  const [book] = await db
    .insert(books)
    .values({ slug: "p-and-p", title: "Pride and Prejudice", authorId: author!.id, source: "standard_ebooks", sourceId: "x", license: "CC0-1.0", status: "published", rightsCheck: { publishable: true } as never, chapterCount: 2 })
    .returning();
  bookId = book!.id;
  const t1 = await storage.putPublic("books/x/1.html", `<h2>I</h2><p>${CH1}</p>`, "text/html");
  const t2 = await storage.putPublic("books/x/2.html", "<h2>II</h2><p>At the ball, Elizabeth met Mr. Darcy, who would not dance.</p>", "text/html");
  await db.insert(chapters).values([
    { bookId, number: 1, title: "I", textUrl: t1, wordCount: 30 },
    { bookId, number: 2, title: "II", textUrl: t2, wordCount: 12 },
  ]);
});
afterAll(async () => end());

const newJob = async (kind: "summaries" | "index") => (await ctx.db.insert(aiJobs).values({ bookId, kind }).returning())[0]!;

describe("summaries job", () => {
  it("retries a rate limit without redoing finished chapters, and leaves everything for review", async () => {
    const job = await newJob("summaries");
    failOn = "1-minute";
    const first = await runAi(ctx, job.id, false);
    expect(first.status).toBe("retry");
    failOn = null;
    prompts.length = 0;
    const second = await runAi(ctx, job.id, true);
    expect(second.status).toBe("done");
    expect(prompts.some((p) => p.includes("<chapter_text>"))).toBe(false); // chapters weren't sent again

    const rows = await ctx.db.select().from(summaries).where(eq(summaries.bookId, bookId));
    expect(rows.map((r) => r.length).sort()).toEqual(["chapter", "chapter", "long", "short"]);
    expect(rows.every((r) => r.status === "in_review")).toBe(true);
    const ch1 = rows.find((r) => r.length === "chapter" && r.text.includes("famous"))!;
    expect(ch1.copiedRuns).toEqual(["a single man in possession of a good fortune, must be in want of a wife"]);

    const insights = await ctx.db.select().from(bookInsights).where(eq(bookInsights.bookId, bookId));
    const companion = insights.find((i) => i.kind === "companion")!;
    expect((companion.data as { name: string; chapter: number }[]).map((e) => [e.name, e.chapter])).toEqual([
      ["Longbourn", 1],
      ["Mr. Bennet", 1],
      ["Mr. Darcy", 2],
    ]);
    const done = await ctx.db.query.aiJobs.findFirst({ where: eq(aiJobs.id, job.id) });
    expect(done).toMatchObject({ status: "done", stepsDone: 6, stepsTotal: 6 });
    expect(done!.inputTokens).toBeGreaterThan(0);
  });

  it("a new run replaces drafts but keeps what is published", async () => {
    await ctx.db.update(summaries).set({ status: "published" }).where(eq(summaries.length, "short"));
    await runAi(ctx, (await newJob("summaries")).id);
    const shorts = await ctx.db.select().from(summaries).where(eq(summaries.length, "short"));
    expect(shorts.map((s) => s.status).sort()).toEqual(["in_review", "published"]);
    expect(await ctx.db.select().from(summaries).where(eq(summaries.length, "chapter"))).toHaveLength(2);
  });

  it("says plainly when Claude isn't set up", async () => {
    const out = await runAi({ ...ctx, llm: null }, (await newJob("summaries")).id);
    expect(out).toEqual({ status: "failed", error: "Claude isn't set up: add ANTHROPIC_API_KEY to the worker's environment." });
  });
});

describe("index job", () => {
  it("stores passages with offsets into the chapter text", async () => {
    const out = await runAi(ctx, (await newJob("index")).id);
    expect(out.status).toBe("done");
    const rows = await ctx.db.select().from(bookChunks).where(eq(bookChunks.bookId, bookId));
    expect(rows).toHaveLength(2);
    const ch1 = rows.find((r) => r.chapterNumber === 1)!;
    expect(ch1.text).toBe(`I${CH1}`);
    expect(ch1).toMatchObject({ start: 0, model: "fake-1" });
    // Rebuilding replaces, never duplicates.
    await runAi(ctx, (await newJob("index")).id);
    expect(await ctx.db.select().from(bookChunks).where(eq(bookChunks.bookId, bookId))).toHaveLength(2);
  });
});
