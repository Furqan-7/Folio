import { checkBookRights, type RightsCheck } from "@folio/shared";
import { eq } from "drizzle-orm";
import type { Db } from "./index";
import { authors, books } from "./schema";

/**
 * Re-runs the rights check for a book from what is stored now, and saves the result.
 * A published book that no longer passes is unpublished at once.
 */
export async function refreshBookRights(db: Db, bookId: string): Promise<RightsCheck | null> {
  const row = await db
    .select({ book: books, author: authors })
    .from(books)
    .innerJoin(authors, eq(authors.id, books.authorId))
    .where(eq(books.id, bookId))
    .limit(1);
  const found = row[0];
  if (!found) return null;
  const check = checkBookRights(found.book, found.author);
  const isPublicDomain = check.india.status === "pass" && check.us.status === "pass";
  await db
    .update(books)
    .set({
      rightsCheck: check,
      isPublicDomain,
      ...(found.book.status === "published" && !check.publishable ? { status: "unpublished" as const } : {}),
    })
    .where(eq(books.id, bookId));
  return check;
}
