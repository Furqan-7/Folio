import { featureEvents, type Db } from "@folio/db";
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
