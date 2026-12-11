import { authors, books, chapters, genres, users, eq } from "@folio/db";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { sessionCookie, setup } from "./helpers";

let t: Awaited<ReturnType<typeof setup>>;
let reader = "";
let other = "";
const ids: Record<string, string> = {};
const chapterIds: string[] = [];

async function addBook(slug: string, title: string, authorId: string, extra: Partial<typeof books.$inferInsert> = {}) {
  const [b] = await t.db
    .insert(books)
    .values({
      slug,
      title,
      authorId,
      source: "standard_ebooks",
      sourceId: slug,
      license: "CC0-1.0",
      status: "published",
      publishedAt: new Date(),
      chapterCount: 2,
      ...extra,
    })
    .returning();
  ids[slug] = b!.id;
  const chs = await t.db
    .insert(chapters)
    .values([
      { bookId: b!.id, number: 1, title: "One", textUrl: `http://x/${slug}/1.html`, wordCount: 100 },
      { bookId: b!.id, number: 2, title: "Two", textUrl: `http://x/${slug}/2.html`, wordCount: 100 },
    ])
    .returning();
  if (slug === "pride-and-prejudice") chapterIds.push(...chs.map((c) => c.id));
  return b!;
}

beforeAll(async () => {
  t = await setup();
  reader = sessionCookie(await t.app.inject({ method: "POST", url: "/auth/signup", payload: { name: "Asha Rao", email: "asha@example.com", password: "reader password" } }));
  other = sessionCookie(await t.app.inject({ method: "POST", url: "/auth/signup", payload: { name: "Ben Ito", email: "ben@example.com", password: "reader password" } }));
  const [fiction, philosophy] = await t.db
    .insert(genres)
    .values([
      { name: "Fiction", slug: "fiction" },
      { name: "Philosophy", slug: "philosophy" },
    ])
    .returning();
  const [austen] = await t.db.insert(authors).values({ name: "Jane Austen", slug: "jane-austen", deathYear: 1817 }).returning();
  const [aurelius] = await t.db.insert(authors).values({ name: "Marcus Aurelius", slug: "marcus-aurelius", deathYear: 180 }).returning();
  await addBook("pride-and-prejudice", "Pride and Prejudice", austen!.id, { genreIds: [fiction!.id], wordCount: 122_000, readingMinutes: 512 });
  await addBook("emma", "Emma", austen!.id, { genreIds: [fiction!.id], wordCount: 160_000, readingMinutes: 672 });
  await addBook("meditations", "Meditations", aurelius!.id, {
    genreIds: [philosophy!.id],
    wordCount: 45_000,
    readingMinutes: 189,
    translatorName: "George Long",
    subjects: ["Stoics", "Ethics"],
  });
  await addBook("hidden-draft", "Hidden Draft", austen!.id, { status: "draft" });
});
afterAll(async () => {
  await t.teardown();
});

describe("library", () => {
  it("searches titles, authors, translators and subjects, never drafts", async () => {
    const q = async (s: string) =>
      (await t.app.inject({ method: "GET", url: `/books?q=${encodeURIComponent(s)}` })).json().books.map((b: { slug: string }) => b.slug);
    expect(await q("pride")).toEqual(["pride-and-prejudice"]);
    expect((await q("austen")).sort()).toEqual(["emma", "pride-and-prejudice"]);
    expect(await q("long")).toEqual(["meditations"]);
    expect(await q("stoic")).toEqual(["meditations"]);
    expect(await q("hidden")).toEqual([]);
    expect(await q("100%")).toEqual([]);
  });

  it("filters by genre and length and sorts", async () => {
    const g = await t.app.inject({ method: "GET", url: "/books?genre=philosophy" });
    expect(g.json().books.map((b: { slug: string }) => b.slug)).toEqual(["meditations"]);
    const short = await t.app.inject({ method: "GET", url: "/books?length=medium" });
    expect(short.json().books.map((b: { slug: string }) => b.slug)).toEqual(["meditations"]);
    const longest = await t.app.inject({ method: "GET", url: "/books?sort=longest" });
    expect(longest.json().books[0].slug).toBe("emma");
    expect(longest.json().total).toBe(3);
    const none = await t.app.inject({ method: "GET", url: "/books?genre=nope" });
    expect(none.json().total).toBe(0);
  });

  it("lists genres with published counts", async () => {
    const res = await t.app.inject({ method: "GET", url: "/genres" });
    expect(res.json().genres).toEqual([
      expect.objectContaining({ slug: "fiction", bookCount: 2 }),
      expect.objectContaining({ slug: "philosophy", bookCount: 1 }),
    ]);
  });

  it("builds collections from rules, hiding empty ones", async () => {
    const res = await t.app.inject({ method: "GET", url: "/collections" });
    const bySlug = Object.fromEntries(res.json().collections.map((c: { slug: string; total: number }) => [c.slug, c.total]));
    expect(bySlug["under-200-pages"]).toBe(1);
    expect(bySlug["in-translation"]).toBe(1);
    expect(bySlug["long-reads"]).toBe(1);
    expect(bySlug["new-in-the-library"]).toBe(3);
    const one = await t.app.inject({ method: "GET", url: "/collections/start-with-philosophy" });
    expect(one.json().books[0].slug).toBe("meditations");
    expect((await t.app.inject({ method: "GET", url: "/collections/made-up" })).statusCode).toBe(404);
  });

  it("shows an author's published books only", async () => {
    const res = await t.app.inject({ method: "GET", url: "/authors/jane-austen" });
    expect(res.json().books.map((b: { slug: string }) => b.slug).sort()).toEqual(["emma", "pride-and-prejudice"]);
    expect(res.json().author.deathYearSource).toBeUndefined();
  });

  it("hides drafts from the detail page", async () => {
    expect((await t.app.inject({ method: "GET", url: "/books/hidden-draft" })).statusCode).toBe(404);
    const res = await t.app.inject({ method: "GET", url: "/books/meditations" });
    expect(res.json().book.genres[0].slug).toBe("philosophy");
    expect(res.json().chapters[0].id).toBeTruthy();
    expect(res.json().me).toBeNull();
  });
});

describe("shelves and progress", () => {
  it("needs sign-in", async () => {
    expect((await t.app.inject({ method: "GET", url: "/me/books" })).statusCode).toBe(401);
  });

  it("shelves a book, then opening it moves it to currently reading", async () => {
    const id = ids["pride-and-prejudice"];
    const put = await t.app.inject({ method: "PUT", url: `/me/books/${id}`, headers: { cookie: reader }, payload: { shelf: "want" } });
    expect(put.json().shelf.shelf).toBe("want");
    const p = await t.app.inject({
      method: "PUT",
      url: "/me/progress",
      headers: { cookie: reader },
      payload: { bookId: id, chapter: 2, position: 40, percent: 61.5 },
    });
    expect(p.json().progress).toMatchObject({ shelf: "reading", lastChapter: 2, lastPosition: 40, progressPercent: 61.5 });
    const cont = await t.app.inject({ method: "GET", url: "/me/continue", headers: { cookie: reader } });
    expect(cont.json().books[0]).toMatchObject({ slug: "pride-and-prejudice", progressPercent: 61.5 });
    const shelves = await t.app.inject({ method: "GET", url: "/me/books", headers: { cookie: reader } });
    expect(shelves.json().counts).toMatchObject({ reading: 1, want: 0 });
  });

  it("refuses chapters past the end and drafts", async () => {
    const bad = await t.app.inject({
      method: "PUT",
      url: "/me/progress",
      headers: { cookie: reader },
      payload: { bookId: ids["pride-and-prejudice"], chapter: 9, position: 0, percent: 1 },
    });
    expect(bad.statusCode).toBe(400);
    const draft = await t.app.inject({ method: "PUT", url: `/me/books/${ids["hidden-draft"]}`, headers: { cookie: reader }, payload: { shelf: "want" } });
    expect(draft.statusCode).toBe(404);
  });

  it("finished sets progress to 100 and stays finished when reopened", async () => {
    const id = ids["meditations"];
    await t.app.inject({ method: "PUT", url: `/me/books/${id}`, headers: { cookie: reader }, payload: { shelf: "finished" } });
    const p = await t.app.inject({ method: "PUT", url: "/me/progress", headers: { cookie: reader }, payload: { bookId: id, chapter: 1, position: 0, percent: 3 } });
    expect(p.json().progress.shelf).toBe("finished");
  });

  it("recommends unshelved books in the genres you read", async () => {
    const res = await t.app.inject({ method: "GET", url: "/recommendations", headers: { cookie: reader } });
    expect(res.json().basedOn).toBe("genres");
    expect(res.json().books.map((b: { slug: string }) => b.slug)).toEqual(["emma"]);
  });
});

describe("highlights, bookmarks and reviews", () => {
  let highlightId = "";
  it("saves a highlight with a note and lists it with the book", async () => {
    const res = await t.app.inject({
      method: "POST",
      url: "/me/highlights",
      headers: { cookie: reader },
      payload: { bookId: ids["pride-and-prejudice"], chapterId: chapterIds[0], start: 0, end: 20, quote: "It is a truth", note: "Opening line" },
    });
    expect(res.statusCode).toBe(201);
    highlightId = res.json().highlight.id;
    const list = await t.app.inject({ method: "GET", url: "/me/highlights?q=truth", headers: { cookie: reader } });
    expect(list.json().highlights[0]).toMatchObject({ quote: "It is a truth", bookTitle: "Pride and Prejudice", chapterNumber: 1 });
  });

  it("rejects a chapter from another book and empty ranges", async () => {
    const wrong = await t.app.inject({
      method: "POST",
      url: "/me/highlights",
      headers: { cookie: reader },
      payload: { bookId: ids["emma"], chapterId: chapterIds[0], start: 0, end: 5, quote: "x" },
    });
    expect(wrong.statusCode).toBe(400);
    const empty = await t.app.inject({
      method: "POST",
      url: "/me/highlights",
      headers: { cookie: reader },
      payload: { bookId: ids["pride-and-prejudice"], chapterId: chapterIds[0], start: 5, end: 5, quote: "" },
    });
    expect(empty.statusCode).toBe(400);
  });

  it("keeps highlights private to their owner", async () => {
    const patch = await t.app.inject({ method: "PATCH", url: `/me/highlights/${highlightId}`, headers: { cookie: other }, payload: { note: "mine now" } });
    expect(patch.statusCode).toBe(404);
    const list = await t.app.inject({ method: "GET", url: "/me/highlights", headers: { cookie: other } });
    expect(list.json().highlights).toHaveLength(0);
    const ok = await t.app.inject({ method: "PATCH", url: `/me/highlights/${highlightId}`, headers: { cookie: reader }, payload: { color: "blue" } });
    expect(ok.json().highlight.color).toBe("blue");
  });

  it("saves bookmarks and returns them with reading state", async () => {
    const res = await t.app.inject({
      method: "POST",
      url: "/me/bookmarks",
      headers: { cookie: reader },
      payload: { bookId: ids["pride-and-prejudice"], chapterId: chapterIds[1], position: 120, excerpt: "However little known" },
    });
    expect(res.statusCode).toBe(201);
    const state = await t.app.inject({ method: "GET", url: `/me/books/${ids["pride-and-prejudice"]}/state`, headers: { cookie: reader } });
    expect(state.json().highlights).toHaveLength(1);
    expect(state.json().bookmarks).toHaveLength(1);
    expect(state.json().shelf.lastChapter).toBe(2);
    const annotated = await t.app.inject({ method: "GET", url: "/me/annotated-books", headers: { cookie: reader } });
    expect(annotated.json().books[0]).toMatchObject({ slug: "pride-and-prejudice", count: 2 });
  });

  it("rates a book once per reader, and shows first names only", async () => {
    const id = ids["pride-and-prejudice"];
    await t.app.inject({ method: "PUT", url: `/books/${id}/review`, headers: { cookie: reader }, payload: { rating: 4, text: "Sharp." } });
    await t.app.inject({ method: "PUT", url: `/books/${id}/review`, headers: { cookie: reader }, payload: { rating: 5, text: "Sharper." } });
    await t.app.inject({ method: "PUT", url: `/books/${id}/review`, headers: { cookie: other }, payload: { rating: 3 } });
    const detail = await t.app.inject({ method: "GET", url: "/books/pride-and-prejudice", headers: { cookie: reader } });
    expect(detail.json().book).toMatchObject({ rating: 4, ratingCount: 2 });
    expect(detail.json().me.review.rating).toBe(5);
    const list = await t.app.inject({ method: "GET", url: "/books/pride-and-prejudice/reviews" });
    expect(list.json().reviews[0]).toMatchObject({ text: "Sharper.", user: { name: "Asha", username: null } });
    const bad = await t.app.inject({ method: "PUT", url: `/books/${id}/review`, headers: { cookie: reader }, payload: { rating: 6 } });
    expect(bad.statusCode).toBe(400);
  });
});

describe("dictionary and settings", () => {
  it("looks a word up once, then serves it from the cache", async () => {
    const a = await t.app.inject({ method: "GET", url: "/dictionary/Truth", headers: { cookie: reader } });
    expect(a.json().entry.meanings[0].definitions[0].definition).toBe("Meaning of truth");
    await t.app.inject({ method: "GET", url: "/dictionary/truth", headers: { cookie: reader } });
    expect(t.lookups.filter((w) => w === "truth")).toHaveLength(1);
    expect((await t.app.inject({ method: "GET", url: "/dictionary/zzxq", headers: { cookie: reader } })).statusCode).toBe(404);
    expect((await t.app.inject({ method: "GET", url: "/dictionary/two%20words", headers: { cookie: reader } })).statusCode).toBe(400);
  });

  it("says so when the dictionary is down", async () => {
    t.dictionaryState.down = true;
    const res = await t.app.inject({ method: "GET", url: "/dictionary/estate", headers: { cookie: reader } });
    expect(res.statusCode).toBe(503);
    t.dictionaryState.down = false;
  });

  it("saves reader settings to the account", async () => {
    const put = await t.app.inject({
      method: "PUT",
      url: "/me/preferences/reader",
      headers: { cookie: reader },
      payload: { theme: "sepia", font: "sans", fontSize: 21, lineHeight: 1.8, width: 60 },
    });
    expect(put.statusCode).toBe(200);
    const get = await t.app.inject({ method: "GET", url: "/me/preferences", headers: { cookie: reader } });
    expect(get.json().reader).toMatchObject({ theme: "sepia", fontSize: 21 });
    const u = await t.db.query.users.findFirst({ where: eq(users.email, "asha@example.com") });
    expect((u!.preferences as { reader: { width: number } }).reader.width).toBe(60);
  });
});
