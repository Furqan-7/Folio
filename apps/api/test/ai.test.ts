import { askMessages, authors, featureEvents, bookChunks, bookInsights, books, chapters, eq, sql, summaries, userBooks, users } from "@folio/db";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { sessionCookie, setup } from "./helpers";

let t: Awaited<ReturnType<typeof setup>>;
let admin = "";
let reader = "";
let premium = "";
let bookId = "";
const chapterIds: string[] = [];
const TEXT = [
  "<h2>I</h2><p>Emma Woodhouse, handsome, clever, and rich, with a comfortable home and happy disposition.</p>",
  "<h2>II</h2><p>Mr. Weston was a native of Highbury, and born of a respectable family.</p>",
  "<h2>III</h2><p>The secret engagement is revealed at last.</p>",
];

beforeAll(async () => {
  t = await setup();
  const signup = async (name: string, email: string) =>
    sessionCookie(await t.app.inject({ method: "POST", url: "/auth/signup", payload: { name, email, password: "long password 1" } }));
  admin = await signup("Admin", "admin@example.com");
  await t.makeAdmin("admin@example.com");
  reader = await signup("Reader", "reader@example.com");
  premium = await signup("Premium", "premium@example.com");
  await t.db.update(users).set({ plan: "premium" }).where(eq(users.email, "premium@example.com"));
  const [author] = await t.db.insert(authors).values({ name: "Jane Austen", slug: "jane-austen", deathYear: 1817 }).returning();
  const [book] = await t.db
    .insert(books)
    .values({ slug: "emma", title: "Emma", authorId: author!.id, source: "standard_ebooks", sourceId: "emma", license: "CC0-1.0", sourceSaysUsPublicDomain: true, status: "draft", chapterCount: 3 })
    .returning();
  bookId = book!.id;
  for (const [i, html] of TEXT.entries()) {
    const textUrl = await t.storage.putPublic(`books/emma/${i + 1}.html`, html, "text/html");
    const [ch] = await t.db.insert(chapters).values({ bookId, number: i + 1, title: ["I", "II", "III"][i]!, textUrl, wordCount: 12 }).returning();
    chapterIds.push(ch!.id);
  }
  await t.app.inject({ method: "POST", url: `/admin/books/${bookId}/publish`, headers: { cookie: admin } });
});
afterAll(async () => t.teardown());

describe("AI jobs", () => {
  it("lets admins queue a summaries job, once at a time", async () => {
    const a = await t.app.inject({ method: "POST", url: `/admin/books/${bookId}/ai`, headers: { cookie: admin }, payload: { kind: "summaries" } });
    expect(a.statusCode).toBe(201);
    expect(t.enqueued).toContain(a.json().job.id);
    const b = await t.app.inject({ method: "POST", url: `/admin/books/${bookId}/ai`, headers: { cookie: admin }, payload: { kind: "summaries" } });
    expect(b.json().job.id).toBe(a.json().job.id);
    expect((await t.app.inject({ method: "POST", url: `/admin/books/${bookId}/ai`, headers: { cookie: reader }, payload: { kind: "index" } })).statusCode).toBe(403);
  });

  it("only makes audio of a published summary", async () => {
    const [s] = await t.db.insert(summaries).values({ bookId, length: "short", text: "Draft.", status: "in_review" }).returning();
    const res = await t.app.inject({ method: "POST", url: `/admin/books/${bookId}/ai`, headers: { cookie: admin }, payload: { kind: "summary_audio", summaryId: s!.id, voiceId: "openai-nova" } });
    expect(res.statusCode).toBe(422);
    await t.db.delete(summaries).where(eq(summaries.id, s!.id));
  });
});

describe("review and summaries", () => {
  let shortId = "";
  it("hides drafts from readers", async () => {
    const [s] = await t.db.insert(summaries).values({ bookId, length: "short", text: "Emma likes to matchmake.", status: "in_review" }).returning();
    shortId = s!.id;
    await t.db.insert(summaries).values([
      { bookId, length: "long", text: "The whole of Emma, in brief.", status: "published" },
      { bookId, length: "chapter", chapterId: chapterIds[0], text: "Emma is introduced.", status: "published" },
      { bookId, length: "chapter", chapterId: chapterIds[1], text: "Mr. Weston's history.", status: "published" },
    ]);
    const res = await t.app.inject({ method: "GET", url: "/books/emma/summaries", headers: { cookie: reader } });
    expect(res.json().short).toBeNull();
    const queue = await t.app.inject({ method: "GET", url: "/admin/review", headers: { cookie: admin } });
    expect(queue.json().summaries.map((s: { id: string }) => s.id)).toContain(shortId);
  });

  it("runs the copying check on edits, and publishing replaces the old version", async () => {
    const edit = await t.app.inject({
      method: "PUT",
      url: `/admin/summaries/${shortId}`,
      headers: { cookie: admin },
      payload: { text: "Emma Woodhouse, handsome, clever, and rich, with a comfortable home and happy disposition, likes matchmaking." },
    });
    expect(edit.json().summary.copiedRuns).toEqual(["Emma Woodhouse, handsome, clever, and rich, with a comfortable home and happy disposition"]);
    await t.app.inject({ method: "PUT", url: `/admin/summaries/${shortId}`, headers: { cookie: admin }, payload: { text: "Emma, rich and sure of herself, plays matchmaker.", status: "published" } });
    const [s2] = await t.db.insert(summaries).values({ bookId, length: "short", text: "A better summary.", status: "in_review" }).returning();
    await t.app.inject({ method: "PUT", url: `/admin/summaries/${s2!.id}`, headers: { cookie: admin }, payload: { status: "published" } });
    const shorts = await t.db.select().from(summaries).where(eq(summaries.length, "short"));
    expect(shorts.map((s) => [s.text, s.status])).toEqual([["A better summary.", "published"]]);
  });

  it("gives free readers the 1-minute summary and premium readers every length", async () => {
    const free = (await t.app.inject({ method: "GET", url: "/books/emma/summaries", headers: { cookie: reader } })).json();
    expect(free.short.text).toBe("A better summary.");
    expect(free.long).toEqual({ locked: true });
    expect(free.chapters).toEqual({ locked: true, count: 2 });
    const paid = (await t.app.inject({ method: "GET", url: "/books/emma/summaries", headers: { cookie: premium } })).json();
    expect(paid.long.text).toBe("The whole of Emma, in brief.");
    expect(paid.chapters.map((c: { number: number }) => c.number)).toEqual([1, 2]);
  });
});

describe("characters and places", () => {
  it("only lists who a reader has already met", async () => {
    const [i] = await t.db
      .insert(bookInsights)
      .values({
        bookId,
        kind: "companion",
        status: "in_review",
        data: [
          { name: "Emma Woodhouse", kind: "character", chapter: 1, description: "A clever young woman." },
          { name: "Mr. Weston", kind: "character", chapter: 2, description: "A neighbour." },
          { name: "Frank Churchill", kind: "character", chapter: 3, description: "Mr. Weston's son." },
        ],
      })
      .returning();
    const bad = await t.app.inject({ method: "PUT", url: `/admin/insights/${i!.id}`, headers: { cookie: admin }, payload: { data: [{ name: "X" }] } });
    expect(bad.statusCode).toBe(400);
    await t.app.inject({ method: "PUT", url: `/admin/insights/${i!.id}`, headers: { cookie: admin }, payload: { status: "published" } });
    const res = (await t.app.inject({ method: "GET", url: "/books/emma/companion?upTo=2", headers: { cookie: reader } })).json();
    expect(res.entries.map((e: { name: string }) => e.name)).toEqual(["Emma Woodhouse", "Mr. Weston"]);
    expect(res.hidden).toBe(1);
  });
});

describe("Ask the book", () => {
  it("says when the book isn't indexed yet", async () => {
    const res = await t.app.inject({ method: "POST", url: "/books/emma/ask", headers: { cookie: reader }, payload: { question: "Who is Emma?", upToChapter: 1 } });
    expect(res.statusCode).toBe(409);
  });

  it("answers only from the chapters the reader has reached", async () => {
    // Each passage's vector points at its chapter; "chapter 3" in the question points at chapter 3.
    await t.db.insert(bookChunks).values(
      TEXT.map((_, i) => ({ bookId, chapterId: chapterIds[i]!, chapterNumber: i + 1, start: 0, end: 20, text: `Passage from chapter ${i + 1}`, embedding: t.unit(i + 1), model: "fake-1" })),
    );
    t.aiState.answer = { answer: "Emma is a clever young woman.", sources: [1, 9] };
    const res = await t.app.inject({ method: "POST", url: "/books/emma/ask", headers: { cookie: reader }, payload: { question: "What happens in chapter 3?", upToChapter: 2 } });
    expect(res.statusCode).toBe(200);
    const prompt = t.aiState.prompts.at(-1)!;
    expect(prompt).toContain("Passage from chapter 1");
    expect(prompt).toContain("Passage from chapter 2");
    expect(prompt).not.toContain("Passage from chapter 3");
    expect(prompt).toContain("Mr. Weston's history."); // published chapter summaries up to chapter 2
    expect(res.json().message.sources).toEqual([{ chapter: 1, chapterTitle: "I", start: 0, end: 20, excerpt: "Passage from chapter 1" }]);
    expect(res.json().allowance).toMatchObject({ limit: 10, used: 1, left: 9 });
    const history = (await t.app.inject({ method: "GET", url: "/books/emma/ask", headers: { cookie: reader } })).json();
    expect(history.messages).toHaveLength(1);
    expect(history.ready).toBe(true);
  });

  it("stops free readers at the daily limit; premium readers have none", async () => {
    const user = await t.db.query.users.findFirst({ where: eq(users.email, "reader@example.com") });
    await t.db.insert(askMessages).values(Array.from({ length: 9 }, () => ({ userId: user!.id, bookId, question: "q", answer: "a", upToChapter: 1 })));
    const res = await t.app.inject({ method: "POST", url: "/books/emma/ask", headers: { cookie: reader }, payload: { question: "One more?", upToChapter: 1 } });
    expect(res.statusCode).toBe(429);
    expect(res.json().error).toContain("10 questions");
    // Clearing the conversation doesn't give questions back.
    await t.app.inject({ method: "DELETE", url: "/books/emma/ask", headers: { cookie: reader } });
    expect((await t.app.inject({ method: "POST", url: "/books/emma/ask", headers: { cookie: reader }, payload: { question: "Again?", upToChapter: 1 } })).statusCode).toBe(429);
    const ok = await t.app.inject({ method: "POST", url: "/books/emma/ask", headers: { cookie: premium }, payload: { question: "Who is Emma?", upToChapter: 1 } });
    expect(ok.json().allowance).toMatchObject({ limit: null });
  });

  it("explains a passage with the text around it, and reports Claude outages plainly", async () => {
    const text = "Mr. Weston was a native of Highbury";
    const start = "II".length;
    const res = await t.app.inject({ method: "POST", url: "/books/emma/explain", headers: { cookie: premium }, payload: { chapter: 2, start, end: start + text.length, text } });
    expect(res.statusCode).toBe(200);
    expect(res.json().message.answer).toContain("plain words");
    expect(t.aiState.prompts.at(-1)).toContain("born of a respectable family");
    // Counted for the admin's analytics, with no content.
    const counted = await t.db.select().from(featureEvents).where(eq(featureEvents.feature, "explain"));
    expect(counted.length).toBeGreaterThanOrEqual(1);
    const asks = await t.db.select().from(featureEvents).where(eq(featureEvents.feature, "ask"));
    expect(asks.length).toBeGreaterThanOrEqual(1);
    t.aiState.down = true;
    const down = await t.app.inject({ method: "POST", url: "/books/emma/explain", headers: { cookie: premium }, payload: { chapter: 2, start, end: start + text.length, text } });
    t.aiState.down = false;
    expect(down.statusCode).toBe(503);
  });
});

describe("Previously in this book", () => {
  it("recaps the chapters before the one a returning reader stopped in", async () => {
    const user = await t.db.query.users.findFirst({ where: eq(users.email, "premium@example.com") });
    await t.db.insert(userBooks).values({ userId: user!.id, bookId, lastChapter: 3, progressPercent: 70 });
    expect((await t.app.inject({ method: "GET", url: "/books/emma/recap", headers: { cookie: premium } })).json()).toEqual({ show: false });
    await t.db.execute(sql`update user_books set updated_at = now() - interval '5 days'`);
    const res = (await t.app.inject({ method: "GET", url: "/books/emma/recap", headers: { cookie: premium } })).json();
    expect(res).toMatchObject({ show: true, days: 5, lastChapter: 3 });
    expect(res.chapters.map((c: { number: number }) => c.number)).toEqual([1, 2]);
  });
});
