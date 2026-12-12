import { authors, books, chapters, eq, highlights, readingSessions, userBooks, users } from "@folio/db";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { longestRun } from "../src/routes/wrapped";
import { sessionCookie, setup } from "./helpers";

let t: Awaited<ReturnType<typeof setup>>;
let cookie = "";

beforeAll(async () => {
  t = await setup();
  cookie = sessionCookie(await t.app.inject({ method: "POST", url: "/auth/signup", payload: { name: "Meera Nair", email: "meera@example.com", password: "a good password" } }));
  const userId = (await t.db.query.users.findFirst({ where: eq(users.email, "meera@example.com") }))!.id;
  const [author] = await t.db.insert(authors).values({ name: "Jane Austen", slug: "jane-austen", deathYear: 1817 }).returning();
  const [emma, persuasion] = await t.db
    .insert(books)
    .values([
      { slug: "emma", title: "Emma", authorId: author!.id, source: "standard_ebooks", sourceId: "e", license: "CC0-1.0", sourceSaysUsPublicDomain: true, status: "published", chapterCount: 1 },
      { slug: "persuasion", title: "Persuasion", authorId: author!.id, source: "standard_ebooks", sourceId: "p", license: "CC0-1.0", sourceSaysUsPublicDomain: true, status: "published", chapterCount: 1 },
    ])
    .returning();
  const [ch] = await t.db.insert(chapters).values({ bookId: emma!.id, number: 1, title: "One", textUrl: "x", wordCount: 10 }).returning();
  const s = (bookId: string, date: string, minutes: number, mode: "read" | "listen" = "read", hourUtc = 14) => ({
    id: randomUUID(),
    userId,
    bookId,
    mode,
    startedAt: new Date(`${date}T${String(hourUtc).padStart(2, "0")}:00:00Z`),
    endedAt: new Date(`${date}T${String(hourUtc).padStart(2, "0")}:30:00Z`),
    minutes,
    pages: mode === "read" ? minutes / 2 : 0,
    localDate: date,
  });
  await t.db.insert(readingSessions).values([
    s(emma!.id, "2025-03-01", 30),
    s(emma!.id, "2025-03-02", 40),
    s(emma!.id, "2025-03-03", 50, "listen"),
    s(persuasion!.id, "2025-07-10", 20),
    // Another year: not counted.
    s(persuasion!.id, "2024-12-31", 500),
  ]);
  await t.db.insert(userBooks).values({ userId, bookId: emma!.id, shelf: "finished", finishedAt: new Date("2025-03-04T10:00:00Z"), progressPercent: 100 });
  await t.db.insert(highlights).values({ userId, bookId: emma!.id, chapterId: ch!.id, start: 0, end: 40, color: "yellow", quote: "Silly things do cease to be silly if they are done by sensible people.", createdAt: new Date("2025-03-02T10:00:00Z") });
});
afterAll(async () => {
  await t.teardown();
});

describe("Wrapped", () => {
  it("finds the longest run of days", () => {
    expect(longestRun(["2025-01-01", "2025-01-02", "2025-01-04", "2025-01-05", "2025-01-06"])).toEqual({ days: 3, from: "2025-01-04", to: "2025-01-06" });
    expect(longestRun([])).toEqual({ days: 0, from: null, to: null });
  });

  it("lists years with reading", async () => {
    const res = (await t.app.inject({ method: "GET", url: "/me/wrapped", headers: { cookie } })).json();
    expect(res.years).toEqual([2025, 2024]);
  });

  it("sums the year from the reader's own sessions", async () => {
    const res = await t.app.inject({ method: "GET", url: "/me/wrapped/2025", headers: { cookie } });
    expect(res.statusCode).toBe(200);
    const w = res.json();
    expect(w.complete).toBe(true);
    expect(w.totals).toMatchObject({ minutes: 140, minutesRead: 90, minutesListened: 50, pagesRead: 45, daysRead: 4, booksFinished: 1, highlights: 1 });
    expect(w.longestStreak).toEqual({ days: 3, from: "2025-03-01", to: "2025-03-03" });
    expect(w.monthly[2]).toBe(120);
    expect(w.bestMonth).toBe(3);
    expect(w.bestWeekday).toBe("Monday"); // 2025-03-03 was a Monday, with 50 minutes.
    // 14:00 UTC is 19:30 in India.
    expect(w.timeOfDay).toMatchObject({ id: "evening", share: 100 });
    expect(w.topBooks.map((b: { title: string; minutes: number }) => [b.title, b.minutes])).toEqual([
      ["Emma", 120],
      ["Persuasion", 20],
    ]);
    expect(w.topAuthors[0]).toMatchObject({ name: "Jane Austen", minutes: 140 });
    expect(w.finished.map((b: { title: string }) => b.title)).toEqual(["Emma"]);
    expect(w.savedLine).toMatchObject({ bookTitle: "Emma" });
  });

  it("refuses years that haven't happened", async () => {
    expect((await t.app.inject({ method: "GET", url: "/me/wrapped/2099", headers: { cookie } })).statusCode).toBe(404);
  });
});
