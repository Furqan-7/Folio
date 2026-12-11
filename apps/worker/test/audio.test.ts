import { audioJobs, audioTracks, authors, books, chapters, createDb, eq, runMigrations } from "@folio/db";
import type { SentenceTiming } from "@folio/shared";
import { createStorage } from "@folio/storage";
import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { readMp3 } from "../src/audio/mp3";
import { runAudio, type AudioContext } from "../src/audio/run";
import { chapterText } from "../src/audio/text";
import { TtsError, type TtsProvider } from "../src/audio/tts";

/** MPEG-1 Layer III, 128 kbps, 44.1 kHz, stereo: 417-byte frames of 1152 samples. */
function frames(n: number, { xing = false, id3 = false } = {}) {
  const frame = () => {
    const f = Buffer.alloc(417);
    f.set([0xff, 0xfb, 0x90, 0x00]);
    return f;
  };
  const list = Array.from({ length: n }, frame);
  if (xing) {
    const x = frame();
    x.write("Xing", 36, "latin1");
    list.unshift(x);
  }
  const id3Tag = Buffer.from([0x49, 0x44, 0x33, 3, 0, 0, 0, 0, 0, 20, ...Array(20).fill(0)]);
  return Buffer.concat(id3 ? [id3Tag, ...list] : list);
}
const FRAME = 1152 / 44100;

describe("MP3 joining", () => {
  it("counts frames and duration, dropping ID3 and the Xing header", () => {
    const a = readMp3(frames(100, { xing: true, id3: true }));
    expect(a.frames).toBe(100);
    expect(a.duration).toBeCloseTo(100 * FRAME, 5);
    expect(a.data.length).toBe(100 * 417);
    expect(() => readMp3(Buffer.from("not audio"))).toThrow();
  });
});

describe("chapter text", () => {
  it("counts text like the browser and finds block starts", () => {
    const { text, blockStarts } = chapterText("<h2>I</h2>\n<p>It is a <em>truth</em> &amp; more.</p><p>“Next.”</p>");
    expect(text).toBe("I\nIt is a truth & more.“Next.”");
    expect(blockStarts).toEqual([0, 2, 23]);
  });
});

const BASE = process.env.TEST_DATABASE_URL_AUDIO ?? "postgres://folio:folio@localhost:5432/folio_audio_test";
let ctx: AudioContext;
let end: () => Promise<void>;
let bookId = "";
const calls: string[] = [];
let failNext: TtsError | null = null;

const fake: TtsProvider = {
  name: "Fake",
  maxChars: 60,
  async synthesize(text) {
    if (failNext) {
      const e = failNext;
      failNext = null;
      throw e;
    }
    calls.push(text);
    return { audio: frames(Math.max(1, Math.round(text.length / 2)), { xing: true }) };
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
  const storage = createStorage({ STORAGE_DRIVER: "local", PUBLIC_FILES_URL: "http://cdn.test", LOCAL_STORAGE_DIR: await mkdtemp(path.join(tmpdir(), "folio-audio-")) });
  ctx = { db, storage, providers: { openai: fake } };
  const [author] = await db.insert(authors).values({ name: "Jane Austen", slug: "jane-austen", deathYear: 1817 }).returning();
  const [book] = await db
    .insert(books)
    .values({
      slug: "p-and-p",
      title: "Pride and Prejudice",
      authorId: author!.id,
      source: "standard_ebooks",
      sourceId: "x",
      license: "CC0-1.0",
      status: "published",
      rightsCheck: { publishable: true, summary: "ok" } as never,
      chapterCount: 2,
    })
    .returning();
  bookId = book!.id;
  const t1 = await storage.putPublic("books/x/1.html", "<h2>I</h2>\n<p>It is a truth universally acknowledged. A single man must want a wife.</p>\n<p>However little known.</p>", "text/html");
  const t2 = await storage.putPublic("books/x/2.html", "<h2>II</h2><p>Mr. Bennet was among the earliest.</p>", "text/html");
  await db.insert(chapters).values([
    { bookId, number: 1, title: "I", textUrl: t1, wordCount: 20 },
    { bookId, number: 2, title: "II", textUrl: t2, wordCount: 8 },
  ]);
});
afterAll(async () => {
  await end();
});

async function newJob(voiceId = "openai-nova") {
  const [job] = await ctx.db.insert(audioJobs).values({ bookId, voiceId }).returning();
  return job!;
}

describe("audio generation", () => {
  it("retries a rate limit and keeps the chapters already finished", async () => {
    const job = await newJob();
    // Chapter 1 takes several chunks; fail on chapter 2's only chunk.
    const first = await runAudio({ ...ctx, providers: { openai: { ...fake, synthesize: async (t, v) => (t.includes("Bennet") ? Promise.reject(new TtsError("OpenAI answered 429.", true)) : fake.synthesize(t, v)) } } }, job.id, false);
    expect(first.status).toBe("retry");
    expect((await ctx.db.query.audioJobs.findFirst({ where: eq(audioJobs.id, job.id) }))!.chaptersDone).toBe(1);
    calls.length = 0;
    const second = await runAudio(ctx, job.id, true);
    expect(second.status).toBe("done");
    expect(calls.join(" ")).not.toContain("truth"); // chapter 1 wasn't sent again
    const row = await ctx.db.query.audioJobs.findFirst({ where: eq(audioJobs.id, job.id) });
    expect(row).toMatchObject({ status: "done", chaptersDone: 2, chaptersTotal: 2 });
    expect(row!.characters).toBeGreaterThan(80);
  });

  it("stores one MP3 per chapter with sentence timings that line up with the text", async () => {
    const tracks = await ctx.db.select().from(audioTracks);
    expect(tracks).toHaveLength(2);
    const ch1 = tracks.find((t) => t.audioUrl.includes("/001.mp3"))!;
    const local = (u: string) => ctx.storage.getPublic(ctx.storage.keyFromUrl(u)!);
    const mp3 = readMp3(await local(ch1.audioUrl));
    expect(mp3.duration).toBeCloseTo(ch1.durationSec, 3);
    const timings = JSON.parse((await local(ch1.timestampsUrl!)).toString()) as SentenceTiming[];
    const { text } = chapterText((await local((await ctx.db.query.chapters.findFirst({ where: eq(chapters.number, 1) }))!.textUrl)).toString());
    expect(timings.map((t) => text.slice(t.s, t.e))).toEqual(["I", "It is a truth universally acknowledged.", "A single man must want a wife.", "However little known."]);
    expect(timings.every((t, i) => i === 0 || t.t > timings[i - 1]!.t)).toBe(true);
    expect(timings.at(-1)!.t).toBeLessThan(ch1.durationSec);
  });

  it("explains a missing provider and refuses books that fail the rights check", async () => {
    const missing = await runAudio(ctx, (await newJob("elevenlabs-george")).id);
    expect(missing.error).toContain("ELEVENLABS_API_KEY");
    await ctx.db.update(books).set({ rightsCheck: { publishable: false, summary: "India: no" } as never }).where(eq(books.id, bookId));
    const blocked = await runAudio(ctx, (await newJob("openai-onyx")).id);
    expect(blocked.status).toBe("failed");
    expect(blocked.error).toContain("rights check");
  });
});

void readFile;
