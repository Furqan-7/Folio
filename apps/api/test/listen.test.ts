import { audioJobs, audioTracks, authors, books, chapters, eq, users } from "@folio/db";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { sessionCookie, setup } from "./helpers";

let t: Awaited<ReturnType<typeof setup>>;
let admin = "";
let reader = "";
let bookId = "";

beforeAll(async () => {
  t = await setup();
  admin = sessionCookie(await t.app.inject({ method: "POST", url: "/auth/signup", payload: { name: "Admin", email: "admin@example.com", password: "admin password" } }));
  await t.makeAdmin("admin@example.com");
  reader = sessionCookie(await t.app.inject({ method: "POST", url: "/auth/signup", payload: { name: "Reader", email: "reader@example.com", password: "reader password" } }));
  const [author] = await t.db.insert(authors).values({ name: "Jane Austen", slug: "jane-austen", deathYear: 1817 }).returning();
  const [book] = await t.db
    .insert(books)
    .values({ slug: "emma", title: "Emma", authorId: author!.id, source: "standard_ebooks", sourceId: "emma", license: "CC0-1.0", sourceSaysUsPublicDomain: true, status: "draft", chapterCount: 1 })
    .returning();
  bookId = book!.id;
  const textUrl = await t.app.deps.storage.putPublic("books/emma/1.html", "<h2>I</h2><p>Emma Woodhouse, handsome, clever, and rich.</p>", "text/html");
  const [ch] = await t.db.insert(chapters).values({ bookId, number: 1, title: "I", textUrl, wordCount: 6 }).returning();
  await t.db.insert(audioTracks).values([
    { chapterId: ch!.id, voiceId: "openai-nova", audioUrl: "http://cdn/1.mp3", durationSec: 4.2, timestampsUrl: "http://cdn/1.json" },
    { chapterId: ch!.id, voiceId: "elevenlabs-george", audioUrl: "http://cdn/1g.mp3", durationSec: 4.4, timestampsUrl: "http://cdn/1g.json" },
  ]);
});
afterAll(async () => {
  await t.teardown();
});

describe("generating audio", () => {
  it("refuses books that haven't passed the rights check", async () => {
    const res = await t.app.inject({ method: "POST", url: `/admin/books/${bookId}/audio`, headers: { cookie: admin }, payload: { voiceId: "openai-nova" } });
    expect(res.statusCode).toBe(422);
  });

  it("queues a job once the book passes, and doesn't queue the same voice twice", async () => {
    await t.app.inject({ method: "POST", url: `/admin/books/${bookId}/publish`, headers: { cookie: admin } });
    const a = await t.app.inject({ method: "POST", url: `/admin/books/${bookId}/audio`, headers: { cookie: admin }, payload: { voiceId: "openai-onyx" } });
    expect(a.statusCode).toBe(201);
    expect(t.enqueued).toContain(a.json().job.id);
    const b = await t.app.inject({ method: "POST", url: `/admin/books/${bookId}/audio`, headers: { cookie: admin }, payload: { voiceId: "openai-onyx" } });
    expect(b.statusCode).toBe(200);
    expect(b.json().job.id).toBe(a.json().job.id);
    const bad = await t.app.inject({ method: "POST", url: `/admin/books/${bookId}/audio`, headers: { cookie: admin }, payload: { voiceId: "made-up" } });
    expect(bad.statusCode).toBe(400);
    expect((await t.app.inject({ method: "POST", url: `/admin/books/${bookId}/audio`, headers: { cookie: reader }, payload: { voiceId: "openai-nova" } })).statusCode).toBe(403);
  });

  it("marks the job failed when the queue is down", async () => {
    t.queueState.down = true;
    const res = await t.app.inject({ method: "POST", url: `/admin/books/${bookId}/audio`, headers: { cookie: admin }, payload: { voiceId: "openai-fable" } });
    t.queueState.down = false;
    expect(res.statusCode).toBe(503);
    const failed = await t.db.query.audioJobs.findFirst({ where: eq(audioJobs.voiceId, "openai-fable") });
    expect(failed!.status).toBe("failed");
    const retry = await t.app.inject({ method: "POST", url: `/admin/audio-jobs/${failed!.id}/retry`, headers: { cookie: admin } });
    expect(retry.json().job.status).toBe("queued");
  });

  it("reports coverage per voice", async () => {
    const res = await t.app.inject({ method: "GET", url: `/admin/books/${bookId}/audio`, headers: { cookie: admin } });
    const nova = res.json().voices.find((v: { id: string }) => v.id === "openai-nova");
    expect(nova).toMatchObject({ chapters: 1, seconds: 4.2 });
    expect(res.json().chapters).toBe(1);
  });
});

describe("listening", () => {
  it("gives free readers the basic voice and lists premium voices as locked", async () => {
    const res = await t.app.inject({ method: "GET", url: "/books/emma/listen", headers: { cookie: reader } });
    const voices = res.json().voices;
    expect(voices.find((v: { id: string }) => v.id === "openai-nova")).toMatchObject({ locked: false, tracks: [{ chapter: 1, audioUrl: "http://cdn/1.mp3" }] });
    expect(voices.find((v: { id: string }) => v.id === "elevenlabs-george")).toMatchObject({ locked: true, tracks: [] });
    await t.db.update(users).set({ plan: "premium" }).where(eq(users.email, "reader@example.com"));
    const prem = await t.app.inject({ method: "GET", url: "/books/emma/listen", headers: { cookie: reader } });
    expect(prem.json().voices.find((v: { id: string }) => v.id === "elevenlabs-george").tracks).toHaveLength(1);
  });

  it("serves a chapter's text for the player", async () => {
    const res = await t.app.inject({ method: "GET", url: "/books/emma/chapters/1" });
    expect(res.json()).toMatchObject({ chapter: { number: 1, title: "I" }, html: expect.stringContaining("Emma Woodhouse") });
    expect(res.json().chapter.textUrl).toBeUndefined();
    expect((await t.app.inject({ method: "GET", url: "/books/emma/chapters/2" })).statusCode).toBe(404);
  });

  it("saves audio settings", async () => {
    const put = await t.app.inject({ method: "PUT", url: "/me/preferences/audio", headers: { cookie: reader }, payload: { voiceId: "openai-nova", speed: 1.5, autoplayNext: false } });
    expect(put.statusCode).toBe(200);
    const get = await t.app.inject({ method: "GET", url: "/me/preferences", headers: { cookie: reader } });
    expect(get.json().audio).toMatchObject({ voiceId: "openai-nova", speed: 1.5, autoplayNext: false, deviceVoice: null });
    const bad = await t.app.inject({ method: "PUT", url: "/me/preferences/audio", headers: { cookie: reader }, payload: { speed: 3 } });
    expect(bad.statusCode).toBe(400);
  });
});
