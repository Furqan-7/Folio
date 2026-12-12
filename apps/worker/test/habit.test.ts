import { authors, books, createDb, eq, notifications, pushTokens, readingSessions, runMigrations, streaks, userBooks, users, type Db } from "@folio/db";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { expoPusher, type Mail, type PushMessage } from "../src/habit/deliver";
import { runNewBook, runTick, type HabitCtx } from "../src/habit/run";

const BASE = process.env.TEST_DATABASE_URL_HABIT ?? "postgres://folio:folio@localhost:5432/folio_habit_test";
let db: Db;
let end: () => Promise<void>;
let ctx: HabitCtx;
const pushed: PushMessage[] = [];
const mailed: Mail[] = [];
let invalid: string[] = [];
let readerId = "";
let bookId = "";

beforeAll(async () => {
  const url = new URL(BASE);
  const adminUrl = new URL(BASE);
  adminUrl.pathname = "/postgres";
  const admin = createDb(adminUrl.toString(), { max: 1 }).client;
  await admin.unsafe(`DROP DATABASE IF EXISTS "${url.pathname.slice(1)}" WITH (FORCE)`);
  await admin.unsafe(`CREATE DATABASE "${url.pathname.slice(1)}"`);
  await admin.end();
  const made = createDb(BASE, { max: 4 });
  db = made.db;
  await runMigrations(db);
  end = () => made.client.end();
  ctx = {
    db,
    webUrl: "https://folio.test",
    pusher: {
      async send(m) {
        pushed.push(...m);
        return { invalidTokens: invalid };
      },
    },
    mailer: {
      async send(m) {
        mailed.push(m);
      },
    },
  };
  const [reader] = await db
    .insert(users)
    .values({
      name: "Asha",
      email: "asha@example.com",
      emailVerifiedAt: new Date(),
      timezone: "Asia/Kolkata",
      favouriteGenreIds: [3],
      preferences: { notifications: { reminderTime: "07:30", email: true } },
    })
    .returning();
  readerId = reader!.id;
  // Someone who turned everything off.
  await db.insert(users).values({ name: "Quiet", email: "quiet@example.com", favouriteGenreIds: [3], preferences: { notifications: { reminderTime: null, streakAlerts: false, newBookAlerts: false } } });
  await db.insert(pushTokens).values([
    { token: "ExponentPushToken[good]", userId: readerId, platform: "ios" },
    { token: "ExponentPushToken[gone]", userId: readerId, platform: "android" },
  ]);
  const [author] = await db.insert(authors).values({ name: "Jane Austen", slug: "jane-austen", deathYear: 1817 }).returning();
  const [book] = await db
    .insert(books)
    .values({ slug: "emma", title: "Emma", authorId: author!.id, source: "standard_ebooks", sourceId: "emma", license: "CC0-1.0", status: "published", genreIds: [3], chapterCount: 1 })
    .returning();
  bookId = book!.id;
  await db.insert(userBooks).values({ userId: readerId, bookId, shelf: "reading" });
});
afterAll(async () => end());
beforeEach(() => {
  pushed.length = 0;
  mailed.length = 0;
  invalid = [];
});

// 02:00 UTC is 07:30 in India.
const at = (iso: string) => new Date(iso);

describe("daily reminder", () => {
  it("goes out once at the chosen local time, by push and email", async () => {
    expect((await runTick(ctx, at("2027-03-01T01:55:00Z"))).sent).toBe(0);
    invalid = ["ExponentPushToken[gone]"];
    expect((await runTick(ctx, at("2027-03-01T02:00:00Z"))).sent).toBe(1);
    expect(pushed.map((p) => p.to).sort()).toEqual(["ExponentPushToken[gone]", "ExponentPushToken[good]"]);
    expect(pushed[0]).toMatchObject({ title: "Time to read", body: "Emma is where you left it.", data: { url: "/read/emma" } });
    expect(mailed).toHaveLength(1);
    expect(mailed[0]!.text).toContain("https://folio.test/read/emma");
    // Expo said one device is gone: its token is dropped.
    expect(await db.select().from(pushTokens).where(eq(pushTokens.token, "ExponentPushToken[gone]"))).toHaveLength(0);
    // The next tick doesn't send it again.
    expect((await runTick(ctx, at("2027-03-01T02:05:00Z"))).sent).toBe(0);
    const rows = await db.select().from(notifications).where(eq(notifications.userId, readerId));
    expect(rows.filter((r) => r.kind === "reminder")).toHaveLength(1);
  });

  it("is skipped on a day the reader already read", async () => {
    await db.insert(readingSessions).values({ userId: readerId, bookId, mode: "read", startedAt: at("2027-03-02T01:00:00Z"), endedAt: at("2027-03-02T01:10:00Z"), minutes: 10, localDate: "2027-03-02" });
    await db.insert(streaks).values({ userId: readerId, current: 4, longest: 4, lastActiveDate: "2027-03-02", freezesLeft: 1 });
    expect((await runTick(ctx, at("2027-03-02T02:00:00Z"))).sent).toBe(0);
  });
});

describe("streak at risk", () => {
  it("warns in the evening when today has no reading yet", async () => {
    // 15:00 UTC is 20:30 in India, the day after the last active day.
    const res = await runTick(ctx, at("2027-03-03T15:00:00Z"));
    expect(res.sent).toBe(1);
    expect(pushed[0]).toMatchObject({ title: "Your streak is at risk" });
    expect(pushed[0]!.body).toContain("4-day streak");
    expect((await runTick(ctx, at("2027-03-03T15:10:00Z"))).sent).toBe(0);
  });

  it("mentions the freeze it will use after a missed day", async () => {
    await runTick(ctx, at("2027-03-04T15:00:00Z"));
    expect(pushed.find((p) => p.title === "Your streak is at risk")!.body).toContain("use a freeze");
  });
});

describe("new book alerts", () => {
  it("tells readers whose favourite genres match, once, and not those who opted out", async () => {
    expect((await runNewBook(ctx, bookId)).sent).toBe(1);
    expect(pushed[0]).toMatchObject({ title: "New in the library", body: "Emma by Jane Austen is now in the library." });
    expect((await runNewBook(ctx, bookId)).sent).toBe(0);
  });
});

describe("Expo pusher", () => {
  it("batches by 100 and reports unregistered devices", async () => {
    const calls: unknown[][] = [];
    const fake = (async (_url: string, init: RequestInit) => {
      const batch = JSON.parse(String(init.body)) as unknown[];
      calls.push(batch);
      return new Response(JSON.stringify({ data: batch.map((_, i) => (i === 0 ? { status: "error", details: { error: "DeviceNotRegistered" } } : { status: "ok" })) }));
    }) as typeof fetch;
    const p = expoPusher({ fetch: fake });
    const msgs = Array.from({ length: 150 }, (_, i) => ({ to: `ExponentPushToken[${i}]`, title: "t", body: "b" }));
    const { invalidTokens } = await p.send(msgs);
    expect(calls.map((c) => c.length)).toEqual([100, 50]);
    expect(invalidTokens).toEqual(["ExponentPushToken[0]", "ExponentPushToken[100]"]);
  });
});
