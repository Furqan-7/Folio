import { authors, books, chapters, eq, notifications, readingSessions, streaks, users } from "@folio/db";
import { addDays, localDate } from "@folio/shared";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { sessionCookie, setup } from "./helpers";

let t: Awaited<ReturnType<typeof setup>>;
let admin = "";
let reader = "";
let other = "";
let bookId = "";
let readerId = "";

const beat = (cookie: string, body: Record<string, unknown>) => t.app.inject({ method: "POST", url: "/me/sessions/heartbeat", headers: { cookie }, payload: { bookId, mode: "read", ...body } });

beforeAll(async () => {
  t = await setup();
  admin = sessionCookie(await t.app.inject({ method: "POST", url: "/auth/signup", payload: { name: "Admin", email: "admin@example.com", password: "admin password" } }));
  await t.makeAdmin("admin@example.com");
  reader = sessionCookie(await t.app.inject({ method: "POST", url: "/auth/signup", payload: { name: "Reader", email: "reader@example.com", password: "reader password" } }));
  other = sessionCookie(await t.app.inject({ method: "POST", url: "/auth/signup", payload: { name: "Other", email: "other@example.com", password: "other password" } }));
  readerId = (await t.db.query.users.findFirst({ where: eq(users.email, "reader@example.com") }))!.id;
  const [author] = await t.db.insert(authors).values({ name: "Jane Austen", slug: "jane-austen", deathYear: 1817 }).returning();
  const [book] = await t.db
    .insert(books)
    .values({ slug: "emma", title: "Emma", authorId: author!.id, source: "standard_ebooks", sourceId: "emma", license: "CC0-1.0", sourceSaysUsPublicDomain: true, status: "draft", chapterCount: 1 })
    .returning();
  bookId = book!.id;
  const textUrl = await t.app.deps.storage.putPublic("books/emma/1.html", "<p>Emma Woodhouse, handsome, clever, and rich.</p>", "text/html");
  await t.db.insert(chapters).values({ bookId, number: 1, title: "I", textUrl, wordCount: 6 });
});
afterAll(async () => {
  await t.teardown();
});

describe("publishing", () => {
  it("queues new book alerts the first time a book is published only", async () => {
    await t.app.inject({ method: "POST", url: `/admin/books/${bookId}/publish`, headers: { cookie: admin } });
    expect(t.habitJobs).toEqual([{ kind: "new_book", bookId }]);
    await t.app.inject({ method: "POST", url: `/admin/books/${bookId}/unpublish`, headers: { cookie: admin } });
    await t.app.inject({ method: "POST", url: `/admin/books/${bookId}/publish`, headers: { cookie: admin } });
    expect(t.habitJobs).toHaveLength(1);
  });
});

describe("reading sessions and the streak", () => {
  it("adds heartbeats to one session and counts the day once it has a minute", async () => {
    const sessionId = randomUUID();
    const a = await beat(reader, { sessionId, seconds: 30, chars: 3000 });
    expect(a.statusCode).toBe(200);
    expect(a.json().streak).toMatchObject({ current: 0, doneToday: false });
    const b = await beat(reader, { sessionId, seconds: 30, chars: 3000 });
    expect(b.json().minutesToday).toBe(1);
    expect(b.json().streak).toMatchObject({ current: 1, doneToday: true, freezesLeft: 1 });
    expect(b.json().newBadges.map((x: { id: string }) => x.id)).toContain("first-day");
    const rows = await t.db.select().from(readingSessions).where(eq(readingSessions.id, sessionId));
    expect(rows).toHaveLength(1);
    // 6000 characters is 1,000 words: 1,000 / 275 pages.
    expect(rows[0]!.pages).toBeCloseTo(1000 / 275, 3);
  });

  it("caps one heartbeat and refuses someone else's session id", async () => {
    const sessionId = randomUUID();
    await beat(reader, { sessionId, seconds: 900 });
    const row = await t.db.query.readingSessions.findFirst({ where: eq(readingSessions.id, sessionId) });
    expect(row!.minutes).toBe(2);
    expect((await beat(other, { sessionId, seconds: 30 })).statusCode).toBe(409);
  });

  it("files late offline heartbeats under the day they happened", async () => {
    const at = new Date(Date.now() - 2 * 86_400_000).toISOString();
    await beat(reader, { sessionId: randomUUID(), seconds: 60, mode: "listen", at });
    const stats = (await t.app.inject({ method: "GET", url: "/me/stats", headers: { cookie: reader } })).json();
    const day = localDate(new Date(at), "Asia/Kolkata");
    expect(stats.heatmap.days.find((d: { date: string }) => d.date === day)).toMatchObject({ listen: 1 });
  });

  it("spends a freeze when a day was missed", async () => {
    const today = localDate(new Date(), "Asia/Kolkata");
    await t.db.update(streaks).set({ current: 5, longest: 5, lastActiveDate: addDays(today, -2), freezesLeft: 1, frozenDates: [] }).where(eq(streaks.userId, readerId));
    // A new day starts only when the date moves on, so fake "today" not being counted yet.
    await t.db.delete(readingSessions).where(eq(readingSessions.localDate, today));
    const res = await beat(reader, { sessionId: randomUUID(), seconds: 60 });
    expect(res.json().streak).toMatchObject({ current: 6, freezesLeft: 0, frozenDates: [addDays(today, -1)] });
  });
});

describe("stats, goals and badges", () => {
  it("counts finished books towards the yearly goal and gives badges", async () => {
    const year = Number(localDate(new Date(), "Asia/Kolkata").slice(0, 4));
    expect((await t.app.inject({ method: "PUT", url: "/me/goal", headers: { cookie: reader }, payload: { year, targetBooks: 1 } })).statusCode).toBe(200);
    const shelf = await t.app.inject({ method: "PUT", url: `/me/books/${bookId}`, headers: { cookie: reader }, payload: { shelf: "finished" } });
    expect(shelf.json().newBadges).toEqual(expect.arrayContaining(["books-1", "goal-met"]));
    const stats = (await t.app.inject({ method: "GET", url: "/me/stats", headers: { cookie: reader } })).json();
    expect(stats.goal).toEqual({ year, target: 1, done: 1 });
    expect(stats.totals.booksFinished).toBe(1);
    expect(stats.totals.minutesListened).toBe(1);
    expect(stats.badges.find((b: { id: string }) => b.id === "books-1").earnedAt).toBeTruthy();
    expect(stats.recentlyFinished[0].slug).toBe("emma");
    // Moving it off "finished" takes it out of the goal.
    await t.app.inject({ method: "PUT", url: `/me/books/${bookId}`, headers: { cookie: reader }, payload: { shelf: "reading" } });
    expect((await t.app.inject({ method: "GET", url: "/me/stats", headers: { cookie: reader } })).json().goal.done).toBe(0);
  });

  it("gives the header its pulse", async () => {
    const res = (await t.app.inject({ method: "GET", url: "/me/pulse", headers: { cookie: reader } })).json();
    expect(res.streak.doneToday).toBe(true);
    expect(res.minutesToday).toBeGreaterThan(0);
    expect(typeof res.unread).toBe("number");
  });

  it("saves onboarding answers", async () => {
    const res = await t.app.inject({ method: "POST", url: "/me/onboarding", headers: { cookie: other }, payload: { genreIds: [], dailyGoalMinutes: 15, yearlyGoal: 12, timezone: "Europe/London" } });
    expect(res.statusCode).toBe(200);
    const prefs = (await t.app.inject({ method: "GET", url: "/me/preferences", headers: { cookie: other } })).json();
    expect(prefs).toMatchObject({ onboarded: true, timezone: "Europe/London", dailyGoalMinutes: 15 });
    expect((await t.app.inject({ method: "PUT", url: "/me/habits", headers: { cookie: other }, payload: { timezone: "Mars/Olympus" } })).statusCode).toBe(400);
  });
});

describe("notifications", () => {
  it("lists badge notifications, counts unread and marks them read", async () => {
    const list = (await t.app.inject({ method: "GET", url: "/me/notifications", headers: { cookie: reader } })).json();
    expect(list.unread).toBeGreaterThan(0);
    expect(list.notifications[0]).not.toHaveProperty("dedupeKey");
    await t.app.inject({ method: "POST", url: "/me/notifications/read", headers: { cookie: reader }, payload: { ids: [list.notifications[0].id] } });
    expect((await t.app.inject({ method: "GET", url: "/me/notifications/unread", headers: { cookie: reader } })).json().unread).toBe(list.unread - 1);
    await t.app.inject({ method: "POST", url: "/me/notifications/read", headers: { cookie: reader }, payload: {} });
    expect((await t.app.inject({ method: "GET", url: "/me/notifications/unread", headers: { cookie: reader } })).json().unread).toBe(0);
    // Another reader never sees them.
    const theirs = await t.db.select().from(notifications).where(eq(notifications.userId, readerId));
    const otherList = (await t.app.inject({ method: "GET", url: "/me/notifications", headers: { cookie: other } })).json();
    expect(otherList.notifications.some((n: { id: string }) => theirs.some((x) => x.id === n.id))).toBe(false);
  });

  it("saves notification settings and push tokens", async () => {
    const bad = await t.app.inject({ method: "PUT", url: "/me/preferences/notifications", headers: { cookie: reader }, payload: { reminderTime: "25:00" } });
    expect(bad.statusCode).toBe(400);
    const ok = await t.app.inject({ method: "PUT", url: "/me/preferences/notifications", headers: { cookie: reader }, payload: { reminderTime: "07:30", email: true } });
    expect(ok.json().notifications).toMatchObject({ reminderTime: "07:30", email: true, streakAlerts: true });
    expect((await t.app.inject({ method: "POST", url: "/me/push-tokens", headers: { cookie: reader }, payload: { token: "nope", platform: "ios" } })).statusCode).toBe(400);
    expect((await t.app.inject({ method: "POST", url: "/me/push-tokens", headers: { cookie: reader }, payload: { token: "ExponentPushToken[abc-123]", platform: "ios" } })).statusCode).toBe(201);
  });
});
