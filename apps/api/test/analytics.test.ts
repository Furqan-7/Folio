import { authors, books, eq, featureEvents, readingSessions, streaks, summaries, userBooks, users } from "@folio/db";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { sessionCookie, setup } from "./helpers";

let t: Awaited<ReturnType<typeof setup>>;
let admin = "";
let reader = "";
const ids: Record<string, string> = {};
const DAY = 86_400_000;
const daysAgo = (n: number) => new Date(Date.now() - n * DAY);
const isoDay = (d: Date) => d.toISOString().slice(0, 10);

const signUp = async (name: string, email: string) =>
  sessionCookie(await t.app.inject({ method: "POST", url: "/auth/signup", payload: { name, email, password: "a good password" } }));

async function session(userId: string, bookId: string, mode: "read" | "listen", at: Date, minutes: number) {
  await t.db.insert(readingSessions).values({ userId, bookId, mode, startedAt: at, endedAt: new Date(at.getTime() + minutes * 60_000), minutes, localDate: isoDay(at) });
}

beforeAll(async () => {
  t = await setup();
  admin = await signUp("Ada Admin", "ada@example.com");
  reader = await signUp("Ravi Reader", "ravi@example.com");
  await signUp("Sita Sleeper", "sita@example.com");
  await t.makeAdmin("ada@example.com");
  for (const e of ["ada", "ravi", "sita"]) ids[e] = (await t.db.query.users.findFirst({ where: eq(users.email, `${e}@example.com`) }))!.id;
  const [a] = await t.db.insert(authors).values({ name: "Jane Austen", slug: "jane-austen", deathYear: 1817 }).returning();
  const base = { authorId: a!.id, source: "standard_ebooks" as const, license: "public-domain", chapterCount: 1, status: "published" as const };
  ids.emma = (await t.db.insert(books).values({ ...base, slug: "emma", title: "Emma", sourceId: "1" }).returning())[0]!.id;
  ids.persuasion = (await t.db.insert(books).values({ ...base, slug: "persuasion", title: "Persuasion", sourceId: "2" }).returning())[0]!.id;

  await session(ids.ravi!, ids.emma!, "read", new Date(), 20);
  await session(ids.ravi!, ids.emma!, "listen", daysAgo(2), 15);
  await session(ids.ada!, ids.persuasion!, "read", daysAgo(3), 5);
  await session(ids.ada!, ids.persuasion!, "read", daysAgo(40), 50); // outside 30 days
  await t.db.insert(userBooks).values({ userId: ids.ravi!, bookId: ids.emma!, shelf: "finished", finishedAt: new Date() });
  await t.db.insert(streaks).values([
    { userId: ids.ravi!, current: 8, longest: 12, lastActiveDate: isoDay(new Date()), freezesLeft: 1 },
    { userId: ids.ada!, current: 3, longest: 3, lastActiveDate: isoDay(daysAgo(10)), freezesLeft: 0 },
  ]);
  await t.db.insert(featureEvents).values([
    { feature: "ask", userId: ids.ravi!, bookId: ids.emma! },
    { feature: "ask", userId: ids.ravi!, bookId: ids.emma! },
    { feature: "share_card", userId: ids.ada! },
  ]);
});
afterAll(async () => {
  await t.teardown();
});

describe("admin analytics", () => {
  it("is for admins only", async () => {
    expect((await t.app.inject({ method: "GET", url: "/admin/analytics", headers: { cookie: reader } })).statusCode).toBe(403);
    expect((await t.app.inject({ method: "GET", url: "/admin/analytics?days=12", headers: { cookie: admin } })).statusCode).toBe(400);
  });

  it("counts readers, time, streaks, books and features from the tables", async () => {
    const res = await t.app.inject({ method: "GET", url: "/admin/analytics?days=30", headers: { cookie: admin } });
    expect(res.statusCode).toBe(200);
    const a = res.json();
    expect(a.readers).toMatchObject({ accounts: 3, newAccounts: 3, premium: 0, dau: 1, wau: 2, mau: 2 });
    expect(a.daily).toHaveLength(30);
    const today = a.daily.at(-1);
    expect(today).toMatchObject({ readers: 1, readMinutes: 20, listenMinutes: 0, signups: 3 });
    expect(a.time).toMatchObject({ readMinutes: 25, listenMinutes: 15, sessions: 3, readers: 2, finished: 1 });
    expect(a.streaks).toMatchObject({ live: 1, d1: 0, d7: 1, d30: 0, d100: 0, longest: 12, withFreeze: 1 });
    expect(a.topBooks.map((b: { slug: string }) => b.slug)).toEqual(["emma", "persuasion"]);
    expect(a.topBooks[0]).toMatchObject({ readers: 1, minutes: 35, listenMinutes: 15, finished: 1 });
    const f = Object.fromEntries(a.features.map((x: { feature: string; uses: number; readers: number }) => [x.feature, x]));
    expect(f.ask).toMatchObject({ uses: 2, readers: 1 });
    expect(f.share_card).toMatchObject({ uses: 1, readers: 1 });
    expect(f.listen).toMatchObject({ uses: 1, readers: 1 });
    expect(f.download).toMatchObject({ uses: 0, readers: 0 });

    const longer = (await t.app.inject({ method: "GET", url: "/admin/analytics?days=90", headers: { cookie: admin } })).json();
    expect(longer.time.readMinutes).toBe(75);
    expect(longer.daily).toHaveLength(90);
  });

  it("builds weekly cohorts, leaving weeks that haven't finished empty", async () => {
    // Sita signed up five weeks ago and read in her second week; Ravi read in his first full week too.
    const fiveWeeks = daysAgo(35);
    await t.db.update(users).set({ createdAt: fiveWeeks }).where(eq(users.id, ids.sita!));
    await session(ids.sita!, ids.emma!, "read", new Date(fiveWeeks.getTime() + 8 * DAY), 10);
    const a = (await t.app.inject({ method: "GET", url: "/admin/analytics", headers: { cookie: admin } })).json();
    const sita = a.cohorts.find((c: { size: number; week: string }) => c.week <= isoDay(fiveWeeks) && c.size === 1);
    expect(sita).toBeTruthy();
    expect(sita.w1 + sita.w2).toBeGreaterThanOrEqual(1);
    const latest = a.cohorts.at(-1);
    expect(latest.w1).toBeNull();
  });

  it("counts a summary view once a day per reader and book", async () => {
    const views = () => t.db.select().from(featureEvents).where(eq(featureEvents.feature, "summary_view"));
    await t.app.inject({ method: "GET", url: "/books/emma/summaries", headers: { cookie: reader } });
    expect(await views()).toHaveLength(0); // nothing published yet, so nothing was seen
    await t.db.insert(summaries).values({ bookId: ids.emma!, length: "short", text: "A short one.", status: "published" });
    await t.app.inject({ method: "GET", url: "/books/emma/summaries", headers: { cookie: reader } });
    await t.app.inject({ method: "GET", url: "/books/emma/summaries", headers: { cookie: reader } });
    await t.app.inject({ method: "GET", url: "/books/emma/summaries" });
    expect(await views()).toHaveLength(1);
  });
});
