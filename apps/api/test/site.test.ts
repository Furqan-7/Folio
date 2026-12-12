import { authors, audioTracks, books, chapters, contactMessages, summaries } from "@folio/db";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { sessionCookie, setup } from "./helpers";

let t: Awaited<ReturnType<typeof setup>>;
let reader = "";
let admin = "";

const signUp = async (name: string, email: string) =>
  sessionCookie(await t.app.inject({ method: "POST", url: "/auth/signup", payload: { name, email, password: "a good password" } }));

const message = (over: Record<string, unknown> = {}) => ({
  name: "Mira",
  email: "mira@example.com",
  topic: "help",
  message: "How do I change the reading voice?",
  ...over,
});

beforeAll(async () => {
  t = await setup();
  reader = await signUp("Ravi Reader", "ravi@example.com");
  admin = await signUp("Ada Admin", "ada@example.com");
  await t.makeAdmin("ada@example.com");
});
afterAll(async () => {
  await t.teardown();
});

describe("library stats", () => {
  it("counts only published books, from the database", async () => {
    const empty = await t.app.inject({ method: "GET", url: "/site/stats" });
    expect(empty.json()).toEqual({ books: 0, authors: 0, languages: 0, narrated: 0, summarized: 0 });

    const [a] = await t.db.insert(authors).values({ name: "Jane Austen", slug: "jane-austen", deathYear: 1817 }).returning();
    const [b] = await t.db.insert(authors).values({ name: "Mary Shelley", slug: "mary-shelley", deathYear: 1851 }).returning();
    const base = { source: "standard_ebooks" as const, license: "public-domain", chapterCount: 1 };
    const [emma] = await t.db.insert(books).values({ ...base, slug: "emma", title: "Emma", authorId: a!.id, sourceId: "1", status: "published" }).returning();
    await t.db.insert(books).values({ ...base, slug: "persuasion", title: "Persuasion", authorId: a!.id, sourceId: "2", status: "published", language: "fr" });
    await t.db.insert(books).values({ ...base, slug: "frankenstein", title: "Frankenstein", authorId: b!.id, sourceId: "3", status: "draft" });
    const [ch] = await t.db.insert(chapters).values({ bookId: emma!.id, number: 1, title: "One", textUrl: "c.txt", wordCount: 1 }).returning();
    await t.db.insert(audioTracks).values({ chapterId: ch!.id, voiceId: "v", audioUrl: "a.mp3", durationSec: 3 });
    await t.db.insert(summaries).values({ bookId: emma!.id, length: "short", text: "A short one.", status: "published" });

    const res = await t.app.inject({ method: "GET", url: "/site/stats" });
    expect(res.json()).toEqual({ books: 2, authors: 1, languages: 2, narrated: 1, summarized: 1 });
  });
});

describe("contact form", () => {
  it("checks every field", async () => {
    const res = await t.app.inject({ method: "POST", url: "/contact", payload: message({ email: "nope", message: "hi", topic: "sales" }) });
    expect(res.statusCode).toBe(400);
    expect(Object.keys(res.json().fields).sort()).toEqual(["email", "message", "topic"]);
  });

  it("keeps the message for the admin inbox and links a signed-in sender", async () => {
    t.app.deps.env.SUPPORT_EMAIL = undefined;
    const anon = await t.app.inject({ method: "POST", url: "/contact", payload: message() });
    expect(anon.statusCode).toBe(201);
    const signedIn = await t.app.inject({ method: "POST", url: "/contact", payload: message({ name: "Ravi", email: "ravi@example.com", topic: "billing" }), headers: { cookie: reader } });
    expect(signedIn.statusCode).toBe(201);
    const rows = await t.db.select().from(contactMessages);
    expect(rows).toHaveLength(2);
    expect(rows.find((r) => r.topic === "billing")!.userId).toBeTruthy();
    expect(rows.find((r) => r.topic === "help")!.userId).toBeNull();
    expect(t.mailer.sent.filter((m) => m.subject.startsWith("[Folio contact]"))).toHaveLength(0);
  });

  it("emails the support address when one is set, with replies going to the sender", async () => {
    t.app.deps.env.SUPPORT_EMAIL = "support@folio.test";
    const res = await t.app.inject({ method: "POST", url: "/contact", payload: message({ topic: "copyright", email: "Owner@Example.com" }) });
    expect(res.statusCode).toBe(201);
    const mail = t.mailer.sent.at(-1)!;
    expect(mail.to).toBe("support@folio.test");
    expect(mail.replyTo).toBe("owner@example.com");
    expect(mail.subject).toMatch(/copyright/i);
    expect(mail.text).toContain("How do I change the reading voice?");
    t.app.deps.env.SUPPORT_EMAIL = undefined;
  });

  it("quietly drops messages that fill in the hidden field", async () => {
    const before = (await t.db.select().from(contactMessages)).length;
    const res = await t.app.inject({ method: "POST", url: "/contact", payload: message({ website: "http://spam.example" }) });
    expect(res.statusCode).toBe(201);
    expect(await t.db.select().from(contactMessages)).toHaveLength(before);
  });
});

describe("admin inbox", () => {
  it("is for admins only", async () => {
    expect((await t.app.inject({ method: "GET", url: "/admin/messages", headers: { cookie: reader } })).statusCode).toBe(403);
  });

  it("lists open messages and marks them handled", async () => {
    const open = await t.app.inject({ method: "GET", url: "/admin/messages", headers: { cookie: admin } });
    expect(open.json().counts).toEqual({ open: 3, handled: 0 });
    const ravi = open.json().messages.find((m: { topic: string }) => m.topic === "billing");
    expect(ravi.user.name).toBe("Ravi Reader");

    const done = await t.app.inject({ method: "POST", url: `/admin/messages/${ravi.id}/handled`, payload: { handled: true }, headers: { cookie: admin } });
    expect(done.json().handledAt).toBeTruthy();
    const after = await t.app.inject({ method: "GET", url: "/admin/messages?status=handled", headers: { cookie: admin } });
    expect(after.json().messages.map((m: { id: string }) => m.id)).toEqual([ravi.id]);
    expect(after.json().counts).toEqual({ open: 2, handled: 1 });

    const reopened = await t.app.inject({ method: "POST", url: `/admin/messages/${ravi.id}/handled`, payload: { handled: false }, headers: { cookie: admin } });
    expect(reopened.json().handledAt).toBeNull();
    const missing = await t.app.inject({ method: "POST", url: "/admin/messages/00000000-0000-0000-0000-000000000000/handled", payload: { handled: true }, headers: { cookie: admin } });
    expect(missing.statusCode).toBe(404);
  });
});
