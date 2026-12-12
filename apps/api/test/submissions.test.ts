import { authors, bookReports, books, bookSubmissions, eq, notifications, users } from "@folio/db";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { sessionCookie, setup } from "./helpers";

let t: Awaited<ReturnType<typeof setup>>;
let uploader = "";
let admin = "";
let reader = "";
let uploaderId = "";
let bookId = "";

const signUp = async (name: string, email: string) =>
  sessionCookie(await t.app.inject({ method: "POST", url: "/auth/signup", payload: { name, email, password: "a good password" } }));

const EPUB = Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04]), Buffer.alloc(26), Buffer.from("mimetypeapplication/epub+zip"), Buffer.from("rest of the zip")]);
const PDF = Buffer.from("%PDF-1.4\n% a tiny pdf\n");

const details = (over: Record<string, unknown> = {}) => ({
  title: "The Secret Garden",
  author: "Frances Hodgson Burnett",
  language: "en",
  genreIds: [],
  rights: { type: "public_domain", publicationYear: 1911, authorDeathYear: 1924 },
  confirm: true,
  ...over,
});

function form(fields: Record<string, unknown>, files: { name: string; filename: string; type: string; data: Buffer }[]) {
  const boundary = "----folio-sub";
  const parts: Buffer[] = [];
  for (const [k, v] of Object.entries(fields)) {
    parts.push(Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="${k}"\r\n\r\n${typeof v === "string" ? v : JSON.stringify(v)}\r\n`));
  }
  for (const f of files) {
    parts.push(Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="${f.name}"; filename="${f.filename}"\r\nContent-Type: ${f.type}\r\n\r\n`), f.data, Buffer.from("\r\n"));
  }
  parts.push(Buffer.from(`--${boundary}--\r\n`));
  return { payload: Buffer.concat(parts), headers: { "content-type": `multipart/form-data; boundary=${boundary}` } };
}

const submit = (cookie: string, d: Record<string, unknown>, file: Buffer | null = EPUB, method: "POST" | "PUT" = "POST", url = "/submissions") => {
  const f = form({ details: d }, file ? [{ name: "file", filename: "book.epub", type: "application/epub+zip", data: file }] : []);
  return t.app.inject({ method, url, payload: f.payload, headers: { ...f.headers, cookie } });
};

beforeAll(async () => {
  t = await setup();
  uploader = await signUp("Uma Writer", "uma@example.com");
  admin = await signUp("Ada Admin", "ada@example.com");
  reader = await signUp("Ravi Reader", "ravi@example.com");
  await t.makeAdmin("ada@example.com");
  uploaderId = (await t.db.query.users.findFirst({ where: eq(users.email, "uma@example.com") }))!.id;
  const [author] = await t.db.insert(authors).values({ name: "Jane Austen", slug: "jane-austen", deathYear: 1817 }).returning();
  const [book] = await t.db
    .insert(books)
    .values({ slug: "emma", title: "Emma", authorId: author!.id, source: "submission", sourceId: "x", license: "public-domain", publicationYear: 1815, status: "published", chapterCount: 1, addedByUserId: uploaderId })
    .returning();
  bookId = book!.id;
});
afterAll(async () => {
  await t.teardown();
});

describe("submitting a book", () => {
  it("needs a confirmed email address", async () => {
    const res = await submit(uploader, details());
    expect(res.statusCode).toBe(403);
    expect(res.json().error).toMatch(/confirm your email/i);
    await t.db.update(users).set({ emailVerifiedAt: new Date() }).where(eq(users.id, uploaderId));
  });

  it("only takes EPUB and PDF files, judged by their contents", async () => {
    const res = await submit(uploader, details(), Buffer.from("MZ this is an exe"));
    expect(res.statusCode).toBe(400);
    expect(res.json().fields.file).toBeTruthy();
    const none = await submit(uploader, details(), null);
    expect(none.statusCode).toBe(400);
  });

  it("checks the rights declaration, translators included", async () => {
    const res = await submit(uploader, details({ rights: { type: "public_domain", publicationYear: 1911, authorDeathYear: 1924, translatorName: "A. Translator" } }));
    expect(res.statusCode).toBe(400);
    expect(JSON.stringify(res.json().fields)).toMatch(/translator/i);
    const noConfirm = await submit(uploader, details({ confirm: false }));
    expect(noConfirm.statusCode).toBe(400);
  });

  it("stores the file privately, queues the checks and tells the uploader", async () => {
    const res = await submit(uploader, details());
    expect(res.statusCode).toBe(201);
    const id = res.json().submission.id;
    expect(t.submissionJobs).toContainEqual({ kind: "check", submissionId: id });
    const row = await t.db.query.bookSubmissions.findFirst({ where: eq(bookSubmissions.id, id) });
    expect(row).toMatchObject({ status: "submitted", fileType: "epub", fileSize: EPUB.length, rightsType: "public_domain" });
    expect(row!.fileUrl.startsWith(`submissions/${uploaderId}/${id}/`)).toBe(true);
    expect((await t.storage.getPrivate(row!.fileUrl)).equals(EPUB)).toBe(true);
    expect(t.mailer.sent.some((m) => m.to === "uma@example.com" && /We got "The Secret Garden"/.test(m.subject))).toBe(true);

    const list = await t.app.inject({ method: "GET", url: "/me/submissions", headers: { cookie: uploader } });
    expect(list.json()).toMatchObject({ today: 1, perDay: 3, emailVerified: true });
    expect(list.json().submissions[0]).toMatchObject({ id, title: "The Secret Garden", status: "submitted" });
    // Not someone else's.
    expect((await t.app.inject({ method: "GET", url: `/me/submissions/${id}`, headers: { cookie: reader } })).statusCode).toBe(404);
  });

  it("allows a few a day", async () => {
    expect((await submit(uploader, details({ title: "Two" }), PDF)).statusCode).toBe(201);
    expect((await submit(uploader, details({ title: "Three" }))).statusCode).toBe(201);
    const fourth = await submit(uploader, details({ title: "Four" }));
    expect(fourth.statusCode).toBe(429);
    expect(fourth.json().error).toMatch(/3 books a day/);
  });
});

describe("review", () => {
  let id = "";
  beforeAll(async () => {
    id = (await t.db.query.bookSubmissions.findFirst({ where: eq(bookSubmissions.title, "The Secret Garden") }))!.id;
  });

  it("is for admins only, and waits for the checks", async () => {
    expect((await t.app.inject({ method: "GET", url: "/admin/submissions", headers: { cookie: reader } })).statusCode).toBe(403);
    const early = await t.app.inject({ method: "POST", url: `/admin/submissions/${id}/decision`, headers: { cookie: admin }, payload: { action: "approve" } });
    expect(early.statusCode).toBe(409);
    const list = await t.app.inject({ method: "GET", url: "/admin/submissions", headers: { cookie: admin } });
    expect(list.json().submissions).toHaveLength(3);
    expect(list.json().submissions[0]).toMatchObject({ uploader: "Uma Writer" });
  });

  it("gives the admin the file as a download", async () => {
    const res = await t.app.inject({ method: "GET", url: `/admin/submissions/${id}/file`, headers: { cookie: admin } });
    expect(res.statusCode).toBe(200);
    expect(res.headers["content-disposition"]).toMatch(/^attachment; filename="The Secret Garden.epub"/);
    expect(res.rawPayload.equals(EPUB)).toBe(true);
    expect((await t.app.inject({ method: "GET", url: `/admin/submissions/${id}/file`, headers: { cookie: uploader } })).statusCode).toBe(403);
  });

  it("asks for changes, and the uploader resubmits", async () => {
    await t.db.update(bookSubmissions).set({ status: "in_review", checkResults: { checkedAt: "x", checks: [{ key: "rights", status: "pass", detail: "ok" }] } }).where(eq(bookSubmissions.id, id));
    const res = await t.app.inject({ method: "POST", url: `/admin/submissions/${id}/decision`, headers: { cookie: admin }, payload: { action: "request_changes", note: "Please add the illustrator's dates." } });
    expect(res.statusCode).toBe(200);
    const note = await t.db.query.notifications.findFirst({ where: eq(notifications.kind, "submission"), orderBy: (n, { desc }) => desc(n.createdAt) });
    expect(note).toMatchObject({ title: "“The Secret Garden” needs changes", body: "Please add the illustrator's dates." });

    // Only while changes are requested; the file is optional the second time.
    const again = await submit(uploader, details({ description: "With dates." }), null, "PUT", `/me/submissions/${id}`);
    expect(again.statusCode).toBe(200);
    const row = await t.db.query.bookSubmissions.findFirst({ where: eq(bookSubmissions.id, id) });
    expect(row).toMatchObject({ status: "submitted", description: "With dates.", reviewNote: null, checkResults: null });
    expect(t.submissionJobs.filter((j) => j.submissionId === id)).toHaveLength(2);
    expect((await submit(uploader, details(), null, "PUT", `/me/submissions/${id}`)).statusCode).toBe(409);
  });

  it("approves and queues the import, or refuses when a ruling check failed", async () => {
    await t.db
      .update(bookSubmissions)
      .set({ status: "in_review", checkResults: { checkedAt: "x", checks: [{ key: "virus", status: "fail", detail: "found" }] } })
      .where(eq(bookSubmissions.id, id));
    const blocked = await t.app.inject({ method: "POST", url: `/admin/submissions/${id}/decision`, headers: { cookie: admin }, payload: { action: "approve" } });
    expect(blocked.statusCode).toBe(422);

    await t.db.update(bookSubmissions).set({ checkResults: { checkedAt: "x", checks: [{ key: "duplicate", status: "fail", detail: "maybe" }] } }).where(eq(bookSubmissions.id, id));
    const bad = await t.app.inject({ method: "POST", url: `/admin/submissions/${id}/decision`, headers: { cookie: admin }, payload: { action: "approve", voiceId: "nope" } });
    expect(bad.statusCode).toBe(400);
    const ok = await t.app.inject({ method: "POST", url: `/admin/submissions/${id}/decision`, headers: { cookie: admin }, payload: { action: "approve", summaries: true } });
    expect(ok.statusCode).toBe(200);
    expect(ok.json().submission).toMatchObject({ status: "approved" });
    expect(t.submissionJobs.at(-1)).toEqual({ kind: "import", submissionId: id, summaries: true, voiceId: null });
    expect(t.mailer.sent.some((m) => /"The Secret Garden" was approved/.test(m.subject))).toBe(true);
    // Approved books can't be withdrawn by the uploader.
    expect((await t.app.inject({ method: "DELETE", url: `/me/submissions/${id}`, headers: { cookie: uploader } })).statusCode).toBe(409);
  });

  it("rejects with a reason, and the uploader can withdraw what's left", async () => {
    const two = (await t.db.query.bookSubmissions.findFirst({ where: eq(bookSubmissions.title, "Two") }))!;
    await t.db.update(bookSubmissions).set({ status: "in_review" }).where(eq(bookSubmissions.id, two.id));
    const short = await t.app.inject({ method: "POST", url: `/admin/submissions/${two.id}/decision`, headers: { cookie: admin }, payload: { action: "reject", reason: "no" } });
    expect(short.statusCode).toBe(400);
    const res = await t.app.inject({ method: "POST", url: `/admin/submissions/${two.id}/decision`, headers: { cookie: admin }, payload: { action: "reject", reason: "This is a modern translation still under copyright." } });
    expect(res.statusCode).toBe(200);
    const mine = await t.app.inject({ method: "GET", url: `/me/submissions/${two.id}`, headers: { cookie: uploader } });
    expect(mine.json().submission).toMatchObject({ status: "rejected", rejectReason: "This is a modern translation still under copyright." });
    expect(mine.json().submission.fileUrl).toBeUndefined();

    const del = await t.app.inject({ method: "DELETE", url: `/me/submissions/${two.id}`, headers: { cookie: uploader } });
    expect(del.statusCode).toBe(200);
    await expect(t.storage.getPrivate(two.fileUrl)).rejects.toThrow();
  });
});

describe("book page credit", () => {
  it("names the uploader, and links them only if their profile is public", async () => {
    const res = await t.app.inject({ method: "GET", url: "/books/emma" });
    expect(res.json().book.addedBy).toEqual({ name: "Uma Writer", username: null });
    await t.db.update(users).set({ username: "uma", isProfilePublic: true }).where(eq(users.id, uploaderId));
    expect((await t.app.inject({ method: "GET", url: "/books/emma" })).json().book.addedBy).toEqual({ name: "Uma Writer", username: "uma" });
  });
});

describe("reports", () => {
  it("takes reports from anyone, but needs a way to reply", async () => {
    const anon = await t.app.inject({ method: "POST", url: "/reports", payload: { book: "emma", reason: "copyright", details: "I hold the rights to this edition." } });
    expect(anon.statusCode).toBe(400);
    expect(anon.json().fields.contactEmail).toBeTruthy();
    const ok = await t.app.inject({
      method: "POST",
      url: "/reports",
      payload: { book: "emma", reason: "copyright", details: "I hold the rights to this edition.", contactEmail: "rights@example.com" },
    });
    expect(ok.statusCode).toBe(201);
    const signedIn = await t.app.inject({ method: "POST", url: "/reports", headers: { cookie: reader }, payload: { book: "emma", reason: "quality", details: "Chapter 3 is missing." } });
    expect(signedIn.statusCode).toBe(201);
    expect((await t.app.inject({ method: "POST", url: "/reports", headers: { cookie: reader }, payload: { book: "nope", reason: "quality", details: "Chapter 3 is missing." } })).statusCode).toBe(404);
  });

  it("lets an admin dismiss one, or take the book down and close every report on it", async () => {
    const list = await t.app.inject({ method: "GET", url: "/admin/reports", headers: { cookie: admin } });
    expect(list.json().reports).toHaveLength(2);
    const quality = list.json().reports.find((r: { reason: string }) => r.reason === "quality");
    expect(quality.reporter).toMatchObject({ email: "ravi@example.com" });
    const copyright = list.json().reports.find((r: { reason: string }) => r.reason === "copyright");

    await t.app.inject({ method: "POST", url: "/reports", headers: { cookie: reader }, payload: { book: "emma", reason: "other", details: "Another note about it." } });
    const other = (await t.db.query.bookReports.findMany({ where: eq(bookReports.reason, "other") }))[0]!;
    const dismissed = await t.app.inject({ method: "POST", url: `/admin/reports/${other.id}/decision`, headers: { cookie: admin }, payload: { action: "dismiss", note: "Not a problem." } });
    expect(dismissed.statusCode).toBe(200);

    const down = await t.app.inject({ method: "POST", url: `/admin/reports/${copyright.id}/decision`, headers: { cookie: admin }, payload: { action: "take_down", note: "Rights holder claim." } });
    expect(down.json()).toEqual({ ok: true, closed: 2 });
    const book = await t.db.query.books.findFirst({ where: eq(books.id, bookId) });
    expect(book!.status).toBe("taken_down");
    expect(book!.rightsNotes).toMatch(/Taken down after a report \(copyright\): Rights holder claim\./);
    expect(t.mailer.sent.filter((m) => /Your report about "Emma"/.test(m.subject)).map((m) => m.to).sort()).toEqual(["ravi@example.com", "ravi@example.com", "rights@example.com"]);
    const again = await t.app.inject({ method: "POST", url: `/admin/reports/${quality.id}/decision`, headers: { cookie: admin }, payload: { action: "dismiss" } });
    expect(again.statusCode).toBe(409);
  });
});
