import { and, eq, follows, sql, users, type Db, type User } from "@folio/db";
import { privacySchema } from "@folio/shared";

/** Whether a reader lets others see what they read, finish and review. */
export function sharesActivity(u: Pick<User, "isProfilePublic" | "preferences">): boolean {
  return u.isProfilePublic && privacySchema.parse(u.preferences?.privacy ?? {}).activity !== "nobody";
}

/** Readers `userId` follows whose activity can be shown, as a SQL id list. */
export function visibleFollowingSql(userId: string) {
  return sql`(
    select f.following_id from ${follows} f
    join ${users} u on u.id = f.following_id
    where f.follower_id = ${userId}
      and u.is_profile_public
      and coalesce(u.preferences->'privacy'->>'activity', 'followers') <> 'nobody'
  )`;
}

export async function followState(db: Db, me: string | null, other: string) {
  const [counts, mine, theirs] = await Promise.all([
    db.execute<{ followers: number; following: number }>(sql`
      select (select count(*)::int from ${follows} where following_id = ${other}) as followers,
             (select count(*)::int from ${follows} where follower_id = ${other}) as following`),
    me ? db.query.follows.findFirst({ where: and(eq(follows.followerId, me), eq(follows.followingId, other)) }) : null,
    me ? db.query.follows.findFirst({ where: and(eq(follows.followerId, other), eq(follows.followingId, me)) }) : null,
  ]);
  const c = [...counts][0] ?? { followers: 0, following: 0 };
  return { followers: c.followers, following: c.following, youFollow: Boolean(mine), followsYou: Boolean(theirs) };
}

/** Monday of the week holding `date` (YYYY-MM-DD). */
export function weekStart(date: string): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}
