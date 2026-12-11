import { and, asc, authors, books, chapters, desc, eq, genres } from "@folio/db";
import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";
import { HttpError } from "../app";

/** Public library endpoints. Only published books are visible here. Phase 2 adds search and filters. */
export const bookRoutes: FastifyPluginAsync = async (app) => {
  const { db } = app.deps;

  app.get("/genres", async () => ({ genres: await db.select().from(genres).orderBy(asc(genres.name)) }));

  app.get("/books", async (req) => {
    const { limit } = z.object({ limit: z.coerce.number().int().min(1).max(60).default(24) }).parse(req.query);
    const rows = await db
      .select({
        id: books.id,
        slug: books.slug,
        title: books.title,
        coverUrl: books.coverUrl,
        readingMinutes: books.readingMinutes,
        author: authors.name,
      })
      .from(books)
      .innerJoin(authors, eq(authors.id, books.authorId))
      .where(eq(books.status, "published"))
      .orderBy(desc(books.publishedAt))
      .limit(limit);
    return { books: rows };
  });

  app.get("/books/:slug", async (req) => {
    const { slug } = req.params as { slug: string };
    const row = await db
      .select({ book: books, author: authors })
      .from(books)
      .innerJoin(authors, eq(authors.id, books.authorId))
      .where(and(eq(books.slug, slug), eq(books.status, "published")))
      .limit(1);
    const found = row[0];
    if (!found) throw new HttpError(404, "Book not found.");
    const list = await db
      .select({ number: chapters.number, title: chapters.title, textUrl: chapters.textUrl, wordCount: chapters.wordCount })
      .from(chapters)
      .where(eq(chapters.bookId, found.book.id))
      .orderBy(asc(chapters.number));
    const { originalFileKey: _private, rightsCheck: _check, ...book } = found.book;
    return {
      book: { ...book, author: { id: found.author.id, name: found.author.name, slug: found.author.slug } },
      chapters: list,
    };
  });
};
