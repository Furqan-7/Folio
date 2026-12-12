import { and, eq, featureEvents, gte, isNull, sql, type Db } from "@folio/db";
import type { TrackedFeature } from "@folio/shared";

/**
 * Counts one use of a feature for the admin analytics page. Only the feature, the reader and the
 * book are kept: no content. Never fails the request it is part of.
 */
export async function track(db: Db, feature: TrackedFeature, userId: string | null, bookId: string | null = null): Promise<void> {
  await db
    .insert(featureEvents)
    .values({ feature, userId, bookId })
    .catch(() => undefined);
}

/**
 * Like track, but at most once a day per reader and book, for things a page load triggers (opening
 * the summary page, loading the player) so reloads don't inflate the count.
 */
export async function trackDaily(db: Db, feature: TrackedFeature, userId: string, bookId: string | null = null): Promise<void> {
  try {
    const seen = await db
      .select({ one: sql`1` })
      .from(featureEvents)
      .where(
        and(
          eq(featureEvents.feature, feature),
          eq(featureEvents.userId, userId),
          bookId ? eq(featureEvents.bookId, bookId) : isNull(featureEvents.bookId),
          gte(featureEvents.createdAt, sql`now() - interval '1 day'`),
        ),
      )
      .limit(1);
    if (seen.length === 0) await track(db, feature, userId, bookId);
  } catch {
    // Counting never breaks the request.
  }
}
