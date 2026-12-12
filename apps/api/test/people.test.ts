import { authors, books, eq, notifications, readingSessions, userBooks, users } from "@folio/db";
import { localDate } from "@folio/shared";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { sessionCookie, setup } from "./helpers";

let t: Awaited<ReturnType<typeof setup>>;
let asha = "";
let ben = "";
let cara = "";
let bookId = "";

const signUp = async (name: string, email: string) =>
  sessionCookie(await t.app.inject({ method: "POST", url: "/auth/signup", payload: { name, email, password: "a good password" } }));
const profile = (cookie: string, body: Record<string, unknown>) =>
  t.app.inject({ method: "PUT", url: "/me/profile", headers: { cookie }, payload: { name: "X", username: null, bio: null, isProfilePublic: false, favouriteGenreIds: [], ...body } });

beforeAll(async () => {
  t = await setup();
  asha = await signUp("Asha Rao", "asha@example.com");
  ben = await signUp("Ben Okafor", "ben@example.com");
  cara = await signUp("Cara Lin", "cara@example.com");
  const [author] = await t.db.insert(authors).values({ name: "Jane Austen", slug: "jane-austen", deathYear: 1817 }).returning();
  const [book] = await t.db
    .insert(books)
    .values({ slug: "emma", title: "Emma", authorId: author!.id, source: "standard_ebooks", sourceId: "emma", license: "CC0-1.0", sourceSaysUsPublicDomain: true, status: "published", chapterCount: 1 })
    .returning();
  bookId = book!.id;
});
afterAll(async () => {
  await t.teardown();
});

describe("profile", () => {
  it("needs a username for a public profile and keeps usernames unique", async () => {
    const a = await profile(asha, { name: "Asha Rao", isProfilePublic: true });
    expect(a.statusCode).toBe(400);
    expect(a.json().fields.username).toBeTruthy();
    const ok = await profile(asha, { name: "Asha Rao", username: "Asha_R", bio: "Reads on the train.", isProfilePublic: true });
    expect(ok.statusCode).toBe(200);
    expect(ok.json().user).toMatchObject({ username: "asha_r", bio: "Reads on the train.", isProfilePublic: true });
    const taken = await profile(ben, { name: "Ben", username: "asha_r" });
    expect(taken.statusCode).toBe(409);
    expect((await profile(ben, { name: "Ben", username: "admin" })).statusCode).toBe(400);
    expect((await profile(ben, { name: "Ben Okafor", username: "ben", isProfilePublic: true })).statusCode).toBe(200);
  });

  it("shows public profiles to anyone and private ones only to their owner", async () => {
    expect((await t.app.inject({ method: "GET", url: "/users/asha_r" })).statusCode).toBe(200);
    await profile(cara, { name: "Cara Lin", username: "cara" });
    expect((await t.app.inject({ method: "GET", url: "/users/cara" })).statusCode).toBe(404);
    const own = await t.app.inject({ method: "GET", url: "/users/cara", headers: { cookie: cara } });
    expect(own.statusCode).toBe(200);
    expect(own.json().self).toBe(true);
  });

  it("rejects a photo that isn't an image", async () => {
    const boundary = "----folio";
    const body = `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="a.png"\r\nContent-Type: image/png\r\n\r\nnot a png\r\n--${boundary}--\r\n`;
    const res = await t.app.inject({ method: "POST", url: "/me/avatar", headers: { cookie: asha, "content-type": `multipart/form-data; boundary=${boundary}` }, payload: body });
    expect(res.statusCode).toBe(400);
  });
});

describe("follows, feed and leaderboard", () => {
  it("follows public profiles only and tells the person followed", async () => {
    expect((await t.app.inject({ method: "POST", url: "/users/cara/follow", headers: { cookie: asha } })).statusCode).toBe(404);
    expect((await t.app.inject({ method: "POST", url: "/users/asha_r/follow", headers: { cookie: asha } })).statusCode).toBe(400);
    const res = await t.app.inject({ method: "POST", url: "/users/ben/follow", headers: { cookie: asha } });
    expect(res.statusCode).toBe(201);
    expect(res.json().social).toMatchObject({ followers: 1, youFollow: true, followsYou: false });
    const ben_ = await t.db.query.users.findFirst({ where: eq(users.email, "ben@example.com") });
    const notes = await t.db.select().from(notifications).where(eq(notifications.userId, ben_!.id));
    expect(notes.map((n) => n.kind)).toEqual(["follow"]);
    // Following again changes nothing and sends nothing.
    expect((await t.app.inject({ method: "POST", url: "/users/ben/follow", headers: { cookie: asha } })).statusCode).toBe(200);
    const list = await t.app.inject({ method: "GET", url: "/users/ben/followers" });
    expect(list.json().people.map((p: { username: string }) => p.username)).toEqual(["asha_r"]);
  });

  it("shows followed readers' activity unless they turned it off", async () => {
    const benId = (await t.db.query.users.findFirst({ where: eq(users.email, "ben@example.com") }))!.id;
    await t.db.insert(userBooks).values({ userId: benId, bookId, shelf: "finished", finishedAt: new Date() });
    await t.app.inject({ method: "PUT", url: `/books/${bookId}/review`, headers: { cookie: ben }, payload: { rating: 5, text: "Wonderful." } });
    const feed = await t.app.inject({ method: "GET", url: "/me/feed", headers: { cookie: asha } });
    expect(feed.statusCode).toBe(200);
    const kinds = feed.json().items.map((i: { kind: string }) => i.kind).sort();
    expect(kinds).toEqual(["finished", "review"]);
    expect(feed.json().items[0].user.username).toBe("ben");

    expect((await t.app.inject({ method: "PUT", url: "/me/privacy", headers: { cookie: ben }, payload: { activity: "nobody" } })).statusCode).toBe(200);
    const hidden = await t.app.inject({ method: "GET", url: "/me/feed", headers: { cookie: asha } });
    expect(hidden.json().items).toEqual([]);
    await t.app.inject({ method: "PUT", url: "/me/privacy", headers: { cookie: ben }, payload: { activity: "followers" } });
  });

  it("ranks you and the people you follow by minutes this week", async () => {
    const benId = (await t.db.query.users.findFirst({ where: eq(users.email, "ben@example.com") }))!.id;
    const ashaId = (await t.db.query.users.findFirst({ where: eq(users.email, "asha@example.com") }))!.id;
    const today = localDate(new Date(), "Asia/Kolkata");
    await t.db.insert(readingSessions).values([
      { id: randomUUID(), userId: benId, bookId, mode: "read", startedAt: new Date(), endedAt: new Date(), minutes: 42, pages: 3, localDate: today },
      { id: randomUUID(), userId: ashaId, bookId, mode: "listen", startedAt: new Date(), endedAt: new Date(), minutes: 12, pages: 0, localDate: today },
    ]);
    const res = await t.app.inject({ method: "GET", url: "/me/leaderboard", headers: { cookie: asha } });
    expect(res.json().rows.map((r: { name: string; minutes: number; you: boolean }) => [r.name, r.minutes, r.you])).toEqual([
      ["Ben Okafor", 42, false],
      ["Asha Rao", 12, true],
    ]);
  });
});

describe("account", () => {
  it("changes the password only with the current one and signs out other devices", async () => {
    const second = await signUp("Dev", "dev@example.com");
    const other = sessionCookie(await t.app.inject({ method: "POST", url: "/auth/signin", payload: { email: "dev@example.com", password: "a good password" } }));
    const wrong = await t.app.inject({ method: "PUT", url: "/me/password", headers: { cookie: second }, payload: { current: "nope", next: "a new password" } });
    expect(wrong.statusCode).toBe(400);
    const ok = await t.app.inject({ method: "PUT", url: "/me/password", headers: { cookie: second }, payload: { current: "a good password", next: "a new password" } });
    expect(ok.statusCode).toBe(200);
    expect((await t.app.inject({ method: "GET", url: "/auth/me", headers: { cookie: second } })).json().user).not.toBeNull();
    expect((await t.app.inject({ method: "GET", url: "/auth/me", headers: { cookie: other } })).json().user).toBeNull();
  });

  it("exports the reader's data", async () => {
    const res = await t.app.inject({ method: "GET", url: "/me/export", headers: { cookie: ben } });
    expect(res.statusCode).toBe(200);
    expect(res.headers["content-disposition"]).toContain("folio-data-");
    const data = res.json();
    expect(data.account.email).toBe("ben@example.com");
    expect(data.account.passwordHash).toBeUndefined();
    expect(data.reviews).toHaveLength(1);
    expect(data.followers).toHaveLength(1);
  });

  it("deletes the account and everything in it after confirming", async () => {
    const bad = await t.app.inject({ method: "DELETE", url: "/me", headers: { cookie: ben }, payload: { confirm: "someone@else.com", password: "a good password" } });
    expect(bad.statusCode).toBe(400);
    const noPw = await t.app.inject({ method: "DELETE", url: "/me", headers: { cookie: ben }, payload: { confirm: "ben@example.com", password: "wrong" } });
    expect(noPw.statusCode).toBe(400);
    const ok = await t.app.inject({ method: "DELETE", url: "/me", headers: { cookie: ben }, payload: { confirm: "Ben@Example.com", password: "a good password" } });
    expect(ok.statusCode).toBe(200);
    expect(await t.db.query.users.findFirst({ where: eq(users.email, "ben@example.com") })).toBeUndefined();
    expect((await t.app.inject({ method: "GET", url: "/users/ben" })).statusCode).toBe(404);
    expect((await t.app.inject({ method: "GET", url: "/me/feed", headers: { cookie: asha } })).json().items).toEqual([]);
  });
});
