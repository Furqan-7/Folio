import { authors, books, eq, featureEvents, notifications, readingSessions, userBooks, users } from "@folio/db";
import { localDate } from "@folio/shared";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { sessionCookie, setup } from "./helpers";

let t: Awaited<ReturnType<typeof setup>>;
let owner = "";
let reader = "";
let stranger = "";
let bookId = "";
const idOf = async (email: string) => (await t.db.query.users.findFirst({ where: eq(users.email, email) }))!.id;
const signUp = async (name: string, email: string) =>
  sessionCookie(await t.app.inject({ method: "POST", url: "/auth/signup", payload: { name, email, password: "a good password" } }));

beforeAll(async () => {
  t = await setup();
  owner = await signUp("Olu Ade", "olu@example.com");
  reader = await signUp("Rani Das", "rani@example.com");
  stranger = await signUp("Sam Lee", "sam@example.com");
  const [author] = await t.db.insert(authors).values({ name: "Mary Shelley", slug: "mary-shelley", deathYear: 1851 }).returning();
  const [book] = await t.db
    .insert(books)
    .values({ slug: "frankenstein", title: "Frankenstein", authorId: author!.id, source: "standard_ebooks", sourceId: "f", license: "CC0-1.0", sourceSaysUsPublicDomain: true, status: "published", chapterCount: 24 })
    .returning();
  bookId = book!.id;
});
afterAll(async () => {
  await t.teardown();
});

describe("book clubs", () => {
  let slug = "";
  let invite = "";

  it("creates a private club for a book in the library", async () => {
    const bad = await t.app.inject({ method: "POST", url: "/clubs", headers: { cookie: owner }, payload: { name: "Monsters", bookSlug: "nope", isPublic: false } });
    expect(bad.statusCode).toBe(400);
    const res = await t.app.inject({ method: "POST", url: "/clubs", headers: { cookie: owner }, payload: { name: "Monday Monsters", bookSlug: "frankenstein", isPublic: false, description: "Two chapters a week." } });
    expect(res.statusCode).toBe(201);
    ({ slug, inviteCode: invite } = res.json().club);
    expect(slug).toMatch(/^monday-monsters-/);
    // Private: not listed, not visible without the invite.
    expect((await t.app.inject({ method: "GET", url: "/clubs", headers: { cookie: stranger } })).json().clubs).toEqual([]);
    expect((await t.app.inject({ method: "GET", url: `/clubs/${slug}`, headers: { cookie: stranger } })).statusCode).toBe(404);
    const preview = await t.app.inject({ method: "GET", url: `/clubs/${slug}?invite=${invite}`, headers: { cookie: stranger } });
    expect(preview.statusCode).toBe(200);
    expect(preview.json().posts).toEqual([]);
    expect(preview.json().club.inviteCode).toBeNull();
  });

  it("lets people with the invite join, and tells the owner", async () => {
    expect((await t.app.inject({ method: "POST", url: `/clubs/${slug}/join`, headers: { cookie: reader }, payload: {} })).statusCode).toBe(404);
    expect((await t.app.inject({ method: "POST", url: `/clubs/${slug}/join`, headers: { cookie: reader }, payload: { invite } })).statusCode).toBe(201);
    const notes = await t.db.select().from(notifications).where(eq(notifications.userId, await idOf("olu@example.com")));
    expect(notes.map((n) => n.kind)).toEqual(["club"]);
    const mine = await t.app.inject({ method: "GET", url: "/clubs", headers: { cookie: reader } });
    expect(mine.json().mine[0]).toMatchObject({ name: "Monday Monsters", members: 2, role: "member" });
    expect(mine.json().mine[0].book.title).toBe("Frankenstein");
  });

  it("hides posts about chapters a member hasn't reached", async () => {
    await t.db.insert(userBooks).values({ userId: await idOf("olu@example.com"), bookId, shelf: "reading", lastChapter: 10, progressPercent: 40 });
    await t.db.insert(userBooks).values({ userId: await idOf("rani@example.com"), bookId, shelf: "reading", lastChapter: 3, progressPercent: 12 });
    expect((await t.app.inject({ method: "POST", url: `/clubs/${slug}/posts`, headers: { cookie: owner }, payload: { text: "The creature speaks!", chapter: 10 } })).statusCode).toBe(201);
    expect((await t.app.inject({ method: "POST", url: `/clubs/${slug}/posts`, headers: { cookie: owner }, payload: { text: "Walton's letters are slow going." , chapter: 1 } })).statusCode).toBe(201);
    expect((await t.app.inject({ method: "POST", url: `/clubs/${slug}/posts`, headers: { cookie: stranger }, payload: { text: "hi" } })).statusCode).toBe(403);

    const view = (await t.app.inject({ method: "GET", url: `/clubs/${slug}`, headers: { cookie: reader } })).json();
    expect(view.me).toMatchObject({ role: "member", chapter: 3 });
    const later = view.posts.find((p: { chapter: number }) => p.chapter === 10);
    const early = view.posts.find((p: { chapter: number }) => p.chapter === 1);
    expect(later).toMatchObject({ hidden: true, text: null, chapter: 10, canDelete: false });
    expect(early).toMatchObject({ hidden: false, text: "Walton's letters are slow going." });
    expect(view.members.map((m: { name: string; chapter: number }) => [m.name, m.chapter])).toEqual([
      ["Olu Ade", 10],
      ["Rani Das", 3],
    ]);
    const ownerView = (await t.app.inject({ method: "GET", url: `/clubs/${slug}`, headers: { cookie: owner } })).json();
    expect(ownerView.posts.find((p: { chapter: number }) => p.chapter === 10)).toMatchObject({ hidden: false, own: true, canDelete: true });
    expect(ownerView.club.inviteCode).toBe(invite);
    expect(await t.db.$count(featureEvents, eq(featureEvents.feature, "club_post"))).toBe(2);
  });

  it("lets only the writer or owner remove a post, and the owner can't just leave", async () => {
    const view = (await t.app.inject({ method: "GET", url: `/clubs/${slug}`, headers: { cookie: owner } })).json();
    const id = view.posts[0].id;
    expect((await t.app.inject({ method: "DELETE", url: `/clubs/${slug}/posts/${id}`, headers: { cookie: reader } })).statusCode).toBe(403);
    expect((await t.app.inject({ method: "DELETE", url: `/clubs/${slug}/posts/${id}`, headers: { cookie: owner } })).statusCode).toBe(200);
    expect((await t.app.inject({ method: "DELETE", url: `/clubs/${slug}/members/me`, headers: { cookie: owner } })).statusCode).toBe(400);
    expect((await t.app.inject({ method: "DELETE", url: `/clubs/${slug}/members/me`, headers: { cookie: reader } })).statusCode).toBe(200);
    expect((await t.app.inject({ method: "DELETE", url: `/clubs/${slug}`, headers: { cookie: reader } })).statusCode).toBe(403);
    expect((await t.app.inject({ method: "DELETE", url: `/clubs/${slug}`, headers: { cookie: owner } })).statusCode).toBe(200);
  });
});

describe("challenges", () => {
  it("counts minutes in the challenge's dates and ranks members", async () => {
    const today = localDate(new Date(), "Asia/Kolkata");
    const bad = await t.app.inject({ method: "POST", url: "/challenges", headers: { cookie: owner }, payload: { title: "Backwards", kind: "minutes", target: 60, startsOn: today, endsOn: "2000-01-01" } });
    expect(bad.statusCode).toBe(400);
    const res = await t.app.inject({ method: "POST", url: "/challenges", headers: { cookie: owner }, payload: { title: "An hour this week", kind: "minutes", target: 60, startsOn: today, endsOn: today } });
    expect(res.statusCode).toBe(201);
    const { id, inviteCode } = res.json().challenge;
    expect((await t.app.inject({ method: "GET", url: `/challenges/${id}`, headers: { cookie: reader } })).statusCode).toBe(404);
    expect((await t.app.inject({ method: "POST", url: `/challenges/${id}/join`, headers: { cookie: reader }, payload: { invite: inviteCode } })).statusCode).toBe(201);

    await t.db.insert(readingSessions).values([
      { id: randomUUID(), userId: await idOf("rani@example.com"), bookId, mode: "read", startedAt: new Date(), endedAt: new Date(), minutes: 75, pages: 4, localDate: today },
      { id: randomUUID(), userId: await idOf("olu@example.com"), bookId, mode: "read", startedAt: new Date(), endedAt: new Date(), minutes: 20, pages: 1, localDate: today },
      // Outside the dates: not counted.
      { id: randomUUID(), userId: await idOf("olu@example.com"), bookId, mode: "read", startedAt: new Date(), endedAt: new Date(), minutes: 500, pages: 1, localDate: "2020-01-01" },
    ]);
    const view = (await t.app.inject({ method: "GET", url: `/challenges/${id}`, headers: { cookie: owner } })).json();
    expect(view.challenge).toMatchObject({ state: "running", daysLeft: 1, mine: true });
    expect(view.standings.map((s: { name: string; progress: number; done: boolean; you: boolean }) => [s.name, s.progress, s.done, s.you])).toEqual([
      ["Rani Das", 75, true, false],
      ["Olu Ade", 20, false, true],
    ]);
    const list = (await t.app.inject({ method: "GET", url: "/me/challenges", headers: { cookie: reader } })).json();
    expect(list.challenges[0]).toMatchObject({ title: "An hour this week", members: 2, you: { rank: 1, progress: 75, done: true } });
  });

  it("lets club members see and join a club's challenge, and tells them about it", async () => {
    const club = (await t.app.inject({ method: "POST", url: "/clubs", headers: { cookie: owner }, payload: { name: "Open readers", isPublic: true } })).json().club;
    await t.app.inject({ method: "POST", url: `/clubs/${club.slug}/join`, headers: { cookie: stranger }, payload: {} });
    const today = localDate(new Date(), "Asia/Kolkata");
    const res = await t.app.inject({ method: "POST", url: "/challenges", headers: { cookie: owner }, payload: { title: "Two books", kind: "books", target: 2, startsOn: today, endsOn: today, clubSlug: club.slug } });
    expect(res.statusCode).toBe(201);
    const { id } = res.json().challenge;
    const notes = await t.db.select().from(notifications).where(eq(notifications.userId, await idOf("sam@example.com")));
    expect(notes.some((n) => n.kind === "challenge")).toBe(true);
    expect((await t.app.inject({ method: "GET", url: "/me/challenges", headers: { cookie: stranger } })).json().open[0]).toMatchObject({ title: "Two books" });
    expect((await t.app.inject({ method: "POST", url: `/challenges/${id}/join`, headers: { cookie: stranger }, payload: {} })).statusCode).toBe(201);
    await t.db.insert(userBooks).values({ userId: await idOf("sam@example.com"), bookId, shelf: "finished", finishedAt: new Date(), progressPercent: 100 });
    const view = (await t.app.inject({ method: "GET", url: `/challenges/${id}`, headers: { cookie: stranger } })).json();
    expect(view.standings.find((s: { you: boolean }) => s.you)).toMatchObject({ progress: 1, done: false });
  });
});

describe("feature events", () => {
  it("records client-only features and refuses others", async () => {
    expect((await t.app.inject({ method: "POST", url: "/me/feature-events", headers: { cookie: reader }, payload: { feature: "share_card", bookId } })).statusCode).toBe(200);
    expect((await t.app.inject({ method: "POST", url: "/me/feature-events", headers: { cookie: reader }, payload: { feature: "ask" } })).statusCode).toBe(400);
    expect(await t.db.$count(featureEvents, eq(featureEvents.feature, "share_card"))).toBe(1);
  });
});
