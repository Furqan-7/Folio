import { and, authors, books, desc, eq, follows, inArray, notify, readingSessions, reviews, sql, userBadges, userBooks, users } from "@folio/db";
import { BADGES, localDate } from "@folio/shared";
import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";
import { HttpError, requireUser } from "../app";
import { cardColumns } from "../lib/catalog";
import { habitStats } from "../lib/habit";
import { followState, sharesActivity, visibleFollowingSql, weekStart } from "../lib/social";

const usernameParam = z.object({ username: z.string().trim().toLowerCase().max(40) });

/** Public profiles, follows, the activity feed and the friends leaderboard. */
export const peopleRoutes: FastifyPluginAsync = async (app) => {
  const { db } = app.deps;

  async function findByUsername(username: string) {
    const u = await db.query.users.findFirst({ where: sql`lower(${users.username}) = ${username}` });
    return u ?? null;
  }

  /** Someone's profile. Private profiles are only visible to their owner. */
  app.get("/users/:username", async (req) => {
    const { username } = usernameParam.parse(req.params);
    const u = await findByUsername(username);
    const self = Boolean(u && req.user?.id === u.id);
    if (!u || (!u.isProfilePublic && !self)) throw new HttpError(404, "This profile is private or doesn't exist.");
    const shelf = (s: "reading" | "finished", limit: number) =>
      db
        .select({ ...cardColumns, progressPercent: userBooks.progressPercent, finishedAt: userBooks.finishedAt })
        .from(userBooks)
        .innerJoin(books, eq(books.id, userBooks.bookId))
        .innerJoin(authors, eq(authors.id, books.authorId))
        .where(and(eq(userBooks.userId, u.id), eq(userBooks.shelf, s), eq(books.status, "published")))
        .orderBy(desc(s === "finished" ? userBooks.finishedAt : userBooks.updatedAt))
        .limit(limit);
    const [stats, reading, finished, social, recentReviews] = await Promise.all([
      habitStats(db, u),
      shelf("reading", 6),
      shelf("finished", 12),
      followState(db, req.user?.id ?? null, u.id),
      db
        .select({ rating: reviews.rating, text: reviews.text, updatedAt: reviews.updatedAt, bookSlug: books.slug, bookTitle: books.title, author: authors.name })
        .from(reviews)
        .innerJoin(books, eq(books.id, reviews.bookId))
        .innerJoin(authors, eq(authors.id, books.authorId))
        .where(and(eq(reviews.userId, u.id), eq(books.status, "published")))
        .orderBy(desc(reviews.updatedAt))
        .limit(5),
    ]);
    return {
      profile: { id: u.id, name: u.name, username: u.username, avatarUrl: u.avatarUrl, bio: u.bio, joinedAt: u.createdAt, isPublic: u.isProfilePublic },
      self,
      social,
      stats: {
        streak: { current: stats.streak.current, longest: stats.streak.longest },
        heatmap: stats.heatmap,
        totals: stats.totals,
        goal: stats.goal,
        favouriteGenres: stats.favouriteGenres,
        badges: stats.badges.filter((b) => b.earnedAt),
        badgeCount: BADGES.length,
      },
      reading: sharesActivity(u) || self ? reading : [],
      finished: sharesActivity(u) || self ? finished : [],
      reviews: recentReviews,
    };
  });

  app.post("/users/:username/follow", { config: { rateLimit: { max: 30, timeWindow: "1 minute" } } }, async (req, reply) => {
    const me = await requireUser(req);
    const { username } = usernameParam.parse(req.params);
    const u = await findByUsername(username);
    if (!u || !u.isProfilePublic) throw new HttpError(404, "This profile is private or doesn't exist.");
    if (u.id === me.id) throw new HttpError(400, "You can't follow yourself.");
    const [row] = await db.insert(follows).values({ followerId: me.id, followingId: u.id }).onConflictDoNothing().returning();
    if (row) {
      const who = me.username && me.isProfilePublic ? me.name : me.name.split(" ")[0] ?? "A reader";
      await notify(db, {
        userId: u.id,
        kind: "follow",
        title: `${who} followed you`,
        body: me.isProfilePublic && me.username ? "See what they're reading." : "They'll see what you read in their feed.",
        url: me.isProfilePublic && me.username ? `/u/${me.username}` : null,
        dedupeKey: `follow:${me.id}`,
      });
    }
    return reply.code(row ? 201 : 200).send({ social: await followState(db, me.id, u.id) });
  });

  app.delete("/users/:username/follow", async (req) => {
    const me = await requireUser(req);
    const { username } = usernameParam.parse(req.params);
    const u = await findByUsername(username);
    if (!u) throw new HttpError(404, "This profile doesn't exist.");
    await db.delete(follows).where(and(eq(follows.followerId, me.id), eq(follows.followingId, u.id)));
    return { social: await followState(db, me.id, u.id) };
  });

  /** Who someone follows, or who follows them. Only public profiles are listed. */
  app.get("/users/:username/:list", async (req) => {
    const { username, list } = usernameParam.extend({ list: z.enum(["followers", "following"]) }).parse(req.params);
    const u = await findByUsername(username);
    if (!u || (!u.isProfilePublic && req.user?.id !== u.id)) throw new HttpError(404, "This profile is private or doesn't exist.");
    const other = list === "followers" ? follows.followerId : follows.followingId;
    const mine = list === "followers" ? follows.followingId : follows.followerId;
    const rows = await db
      .select({ name: users.name, username: users.username, avatarUrl: users.avatarUrl, bio: users.bio })
      .from(follows)
      .innerJoin(users, eq(users.id, other))
      .where(and(eq(mine, u.id), eq(users.isProfilePublic, true)))
      .orderBy(desc(follows.createdAt))
      .limit(200);
    return { people: rows };
  });

  /** Find readers with public profiles, to follow. */
  app.get("/people", async (req) => {
    const { q } = z.object({ q: z.string().trim().max(60).default("") }).parse(req.query);
    if (q.length < 2) return { people: [] };
    const like = `%${q.replace(/[%_\\]/g, (c) => `\\${c}`)}%`;
    const rows = await db
      .select({ name: users.name, username: users.username, avatarUrl: users.avatarUrl, bio: users.bio })
      .from(users)
      .where(and(eq(users.isProfilePublic, true), sql`${users.username} is not null`, sql`(${users.username} ilike ${like} or ${users.name} ilike ${like})`))
      .orderBy(users.name)
      .limit(20);
    return { people: rows };
  });

  /** What the people you follow have been reading: started, finished, reviewed, badges. Last 30 days. */
  app.get("/me/feed", async (req) => {
    const me = await requireUser(req);
    const { before } = z.object({ before: z.iso.datetime().optional() }).parse(req.query);
    const until = before ? new Date(before) : new Date();
    const ids = visibleFollowingSql(me.id);
    const rows = await db.execute<{
      kind: "reading" | "finished" | "want" | "review" | "badge";
      at: string;
      user_id: string;
      book_id: string | null;
      rating: number | null;
      text: string | null;
      badge_id: string | null;
    }>(sql`
      select * from (
        select case when ub.shelf = 'finished' then 'finished' else ub.shelf::text end as kind,
               coalesce(case when ub.shelf = 'finished' then ub.finished_at end, ub.updated_at) as at,
               ub.user_id, ub.book_id, null::int as rating, null::text as text, null::text as badge_id
          from ${userBooks} ub
         where ub.user_id in ${ids} and ub.shelf in ('reading', 'finished', 'want')
        union all
        select 'review', r.updated_at, r.user_id, r.book_id, r.rating, r.text, null
          from ${reviews} r where r.user_id in ${ids}
        union all
        select 'badge', b.earned_at, b.user_id, null, null, null, b.badge_id
          from ${userBadges} b where b.user_id in ${ids}
      ) a
      where a.at < ${until.toISOString()} and a.at > now() - interval '30 days'
      order by a.at desc
      limit 40`);
    const items = [...rows];
    const userIds = [...new Set(items.map((i) => i.user_id))];
    const bookIds = [...new Set(items.map((i) => i.book_id).filter((b): b is string => Boolean(b)))];
    const [people, cards] = await Promise.all([
      userIds.length ? db.select({ id: users.id, name: users.name, username: users.username, avatarUrl: users.avatarUrl }).from(users).where(inArray(users.id, userIds)) : [],
      bookIds.length
        ? db.select(cardColumns).from(books).innerJoin(authors, eq(authors.id, books.authorId)).where(and(inArray(books.id, bookIds), eq(books.status, "published")))
        : [],
    ]);
    const person = new Map(people.map((p) => [p.id, p]));
    const card = new Map(cards.map((c) => [c.id, c]));
    return {
      items: items
        .map((i) => ({
          kind: i.kind,
          at: new Date(i.at).toISOString(),
          user: person.get(i.user_id)!,
          book: i.book_id ? (card.get(i.book_id) ?? null) : null,
          rating: i.rating,
          text: i.text,
          badge: i.badge_id ? (BADGES.find((b) => b.id === i.badge_id) ?? null) : null,
        }))
        // A book taken down since drops out of the feed.
        .filter((i) => i.user && (i.kind === "badge" || i.book)),
      following: await db.$count(follows, eq(follows.followerId, me.id)),
    };
  });

  /** Minutes read and listened this week (or month) by you and the people you follow. */
  app.get("/me/leaderboard", async (req) => {
    const me = await requireUser(req);
    const { period } = z.object({ period: z.enum(["week", "month"]).default("week") }).parse(req.query);
    const today = localDate(new Date(), me.timezone);
    const from = period === "week" ? weekStart(today) : `${today.slice(0, 8)}01`;
    const rows = await db.execute<{ id: string; name: string; username: string | null; avatar_url: string | null; minutes: number; finished: number }>(sql`
      select u.id, u.name, u.username, u.avatar_url,
             coalesce((select sum(rs.minutes) from ${readingSessions} rs where rs.user_id = u.id and rs.local_date >= ${from} and rs.local_date <= ${today}), 0)::real as minutes,
             (select count(*) from ${userBooks} ub where ub.user_id = u.id and ub.shelf = 'finished' and ub.finished_at >= ${from}::date)::int as finished
        from ${users} u
       where u.id = ${me.id} or u.id in ${visibleFollowingSql(me.id)}
       order by minutes desc, u.name
       limit 100`);
    return {
      period,
      from,
      to: today,
      rows: [...rows].map((r, i) => ({ rank: i + 1, id: r.id, name: r.name, username: r.username, avatarUrl: r.avatar_url, minutes: Math.round(Number(r.minutes)), finished: r.finished, you: r.id === me.id })),
    };
  });

};
