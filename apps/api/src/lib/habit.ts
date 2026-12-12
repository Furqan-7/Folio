import {
  and,
  awardBadges,
  books,
  desc,
  eq,
  genres,
  getStreak,
  goals,
  gte,
  booksFinishedBetween,
  readingSessions,
  sql,
  userBadges,
  userBooks,
  yearStart,
  type Db,
  type User,
} from "@folio/db";
import { addDays, BADGES, localDate, viewStreak, WORDS_PER_PAGE } from "@folio/shared";

export { awardBadges };

/** Days shown on the heatmap: a year back from today, starting on a Monday. */
export const HEATMAP_WEEKS = 53;

/** Everything the profile page shows about a reader's habit. */
export async function habitStats(db: Db, user: Pick<User, "id" | "timezone" | "dailyGoalMinutes">, now = new Date()) {
  const today = localDate(now, user.timezone);
  const year = Number(today.slice(0, 4));
  const weekday = (new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7; // Monday = 0
  const from = addDays(today, -(HEATMAP_WEEKS - 1) * 7 - weekday);

  const [days, totals, finishedAll, finishedYear, goal, earned, streak, topGenres, recent] = await Promise.all([
    db
      .select({ date: readingSessions.localDate, mode: readingSessions.mode, minutes: sql<number>`sum(${readingSessions.minutes})::real` })
      .from(readingSessions)
      .where(and(eq(readingSessions.userId, user.id), gte(readingSessions.localDate, from)))
      .groupBy(readingSessions.localDate, readingSessions.mode),
    db
      .select({ mode: readingSessions.mode, minutes: sql<number>`coalesce(sum(${readingSessions.minutes}), 0)::real`, pages: sql<number>`coalesce(sum(${readingSessions.pages}), 0)::real` })
      .from(readingSessions)
      .where(eq(readingSessions.userId, user.id))
      .groupBy(readingSessions.mode),
    db.select({ n: sql<number>`count(*)::int` }).from(userBooks).where(and(eq(userBooks.userId, user.id), eq(userBooks.shelf, "finished"))),
    booksFinishedBetween(db, user.id, yearStart(year, user.timezone), yearStart(year + 1, user.timezone)),
    db.query.goals.findFirst({ where: and(eq(goals.userId, user.id), eq(goals.year, year)) }),
    db.select().from(userBadges).where(eq(userBadges.userId, user.id)),
    getStreak(db, user.id),
    // Favourite genres: where the reading time went.
    db.execute<{ id: number; name: string; slug: string; minutes: number }>(sql`
      select g.id, g.name, g.slug, sum(rs.minutes)::real as minutes
      from ${readingSessions} rs
      join ${books} b on b.id = rs.book_id
      join ${genres} g on g.id = any(b.genre_ids)
      where rs.user_id = ${user.id}
      group by g.id, g.name, g.slug
      order by minutes desc
      limit 3`),
    db
      .select({ id: books.id, slug: books.slug, title: books.title, finishedAt: userBooks.finishedAt })
      .from(userBooks)
      .innerJoin(books, eq(books.id, userBooks.bookId))
      .where(and(eq(userBooks.userId, user.id), eq(userBooks.shelf, "finished")))
      .orderBy(desc(userBooks.finishedAt))
      .limit(6),
  ]);

  const map = new Map<string, { date: string; read: number; listen: number }>();
  for (const d of days) {
    const e = map.get(d.date) ?? { date: d.date, read: 0, listen: 0 };
    e[d.mode] = Math.round(Number(d.minutes) * 10) / 10;
    map.set(d.date, e);
  }
  const byMode = Object.fromEntries(totals.map((t) => [t.mode, t]));
  const minutesToday = (map.get(today)?.read ?? 0) + (map.get(today)?.listen ?? 0);
  const earnedAt = new Map(earned.map((e) => [e.badgeId, e.earnedAt]));

  return {
    today,
    timezone: user.timezone,
    heatmap: { from, to: today, days: [...map.values()].sort((a, b) => a.date.localeCompare(b.date)) },
    streak: viewStreak(streak, today),
    daily: { minutes: Math.round(minutesToday * 10) / 10, goal: user.dailyGoalMinutes },
    totals: {
      minutesRead: Math.round(Number(byMode.read?.minutes ?? 0)),
      minutesListened: Math.round(Number(byMode.listen?.minutes ?? 0)),
      pagesRead: Math.round(Number(byMode.read?.pages ?? 0)),
      wordsPerPage: WORDS_PER_PAGE,
      booksFinished: finishedAll[0]?.n ?? 0,
    },
    goal: { year, target: goal?.targetBooks ?? null, done: finishedYear },
    favouriteGenres: [...topGenres].map((g) => ({ id: g.id, name: g.name, slug: g.slug, minutes: Math.round(Number(g.minutes)) })),
    recentlyFinished: recent,
    badges: BADGES.map((b) => ({ id: b.id, title: b.title, description: b.description, earnedAt: earnedAt.get(b.id) ?? null })),
  };
}

export type HabitStats = Awaited<ReturnType<typeof habitStats>>;
