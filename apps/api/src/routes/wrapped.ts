import { and, authors, books, desc, eq, goals, gte, highlights, lt, reviews, sql, userBadges, userBooks, yearStart, readingSessions, type Db, type User } from "@folio/db";
import { BADGES, STREAK_DAY_MINUTES, localDate } from "@folio/shared";
import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";
import { HttpError, requireUser } from "../app";
import { cardColumns } from "../lib/catalog";
import { track } from "../lib/features";

const DAY_MS = 86_400_000;
const PARTS = [
  { id: "morning", label: "in the morning", from: 5, to: 12 },
  { id: "afternoon", label: "in the afternoon", from: 12, to: 17 },
  { id: "evening", label: "in the evening", from: 17, to: 22 },
  { id: "night", label: "late at night", from: 22, to: 29 },
] as const;
const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

/** Longest run of consecutive dates (YYYY-MM-DD, sorted). */
export function longestRun(dates: string[]): { days: number; from: string | null; to: string | null } {
  let best = { days: 0, from: null as string | null, to: null as string | null };
  let start = 0;
  for (let i = 0; i < dates.length; i++) {
    if (i > 0 && Date.parse(dates[i]!) - Date.parse(dates[i - 1]!) !== DAY_MS) start = i;
    const len = i - start + 1;
    if (len > best.days) best = { days: len, from: dates[start]!, to: dates[i]! };
  }
  return best;
}

/** A reader's year in books, counted in their own time zone. Every number comes from their sessions and shelves. */
export async function wrapped(db: Db, user: User, year: number) {
  const from = `${year}-01-01`;
  const to = `${year}-12-31`;
  const inYear = and(eq(readingSessions.userId, user.id), gte(readingSessions.localDate, from), sql`${readingSessions.localDate} <= ${to}`);
  const startsAt = yearStart(year, user.timezone);
  const endsAt = yearStart(year + 1, user.timezone);

  const [byMode, days, months, weekdays, hours, topBooks, topGenres, topAuthors, finished, hlCount, savedLine, reviewStats, badges, goal] = await Promise.all([
    db
      .select({ mode: readingSessions.mode, minutes: sql<number>`coalesce(sum(${readingSessions.minutes}), 0)::real`, pages: sql<number>`coalesce(sum(${readingSessions.pages}), 0)::real` })
      .from(readingSessions)
      .where(inYear)
      .groupBy(readingSessions.mode),
    db
      .select({ date: readingSessions.localDate, minutes: sql<number>`sum(${readingSessions.minutes})::real` })
      .from(readingSessions)
      .where(inYear)
      .groupBy(readingSessions.localDate)
      .orderBy(readingSessions.localDate),
    db
      .select({ month: sql<number>`extract(month from ${readingSessions.localDate})::int`, minutes: sql<number>`sum(${readingSessions.minutes})::real` })
      .from(readingSessions)
      .where(inYear)
      .groupBy(sql`1`),
    db
      .select({ dow: sql<number>`extract(isodow from ${readingSessions.localDate})::int`, minutes: sql<number>`sum(${readingSessions.minutes})::real` })
      .from(readingSessions)
      .where(inYear)
      .groupBy(sql`1`),
    db
      .select({ hour: sql<number>`extract(hour from ${readingSessions.startedAt} at time zone ${user.timezone})::int`, minutes: sql<number>`sum(${readingSessions.minutes})::real` })
      .from(readingSessions)
      .where(inYear)
      .groupBy(sql`1`),
    db
      .select({ ...cardColumns, minutes: sql<number>`sum(${readingSessions.minutes})::real` })
      .from(readingSessions)
      .innerJoin(books, eq(books.id, readingSessions.bookId))
      .innerJoin(authors, eq(authors.id, books.authorId))
      .where(and(inYear, eq(books.status, "published")))
      .groupBy(books.id, authors.id)
      .orderBy(desc(sql`sum(${readingSessions.minutes})`))
      .limit(5),
    db.execute<{ id: number; name: string; slug: string; minutes: number }>(sql`
      select g.id, g.name, g.slug, sum(rs.minutes)::real as minutes
        from ${readingSessions} rs join ${books} b on b.id = rs.book_id join genres g on g.id = any(b.genre_ids)
       where rs.user_id = ${user.id} and rs.local_date between ${from} and ${to}
       group by g.id order by minutes desc limit 3`),
    db.execute<{ name: string; slug: string; minutes: number }>(sql`
      select a.name, a.slug, sum(rs.minutes)::real as minutes
        from ${readingSessions} rs join ${books} b on b.id = rs.book_id join ${authors} a on a.id = b.author_id
       where rs.user_id = ${user.id} and rs.local_date between ${from} and ${to}
       group by a.id order by minutes desc limit 3`),
    db
      .select({ ...cardColumns, finishedAt: userBooks.finishedAt })
      .from(userBooks)
      .innerJoin(books, eq(books.id, userBooks.bookId))
      .innerJoin(authors, eq(authors.id, books.authorId))
      .where(and(eq(userBooks.userId, user.id), eq(userBooks.shelf, "finished"), gte(userBooks.finishedAt, startsAt), lt(userBooks.finishedAt, endsAt)))
      .orderBy(userBooks.finishedAt),
    db.$count(highlights, and(eq(highlights.userId, user.id), gte(highlights.createdAt, startsAt), lt(highlights.createdAt, endsAt))),
    // The longest line the reader saved this year, as a keepsake. Kept short enough to show.
    db
      .select({ quote: highlights.quote, bookTitle: books.title, author: authors.name, bookId: books.id })
      .from(highlights)
      .innerJoin(books, eq(books.id, highlights.bookId))
      .innerJoin(authors, eq(authors.id, books.authorId))
      .where(and(eq(highlights.userId, user.id), gte(highlights.createdAt, startsAt), lt(highlights.createdAt, endsAt), sql`length(${highlights.quote}) between 30 and 280`))
      .orderBy(desc(sql`length(${highlights.quote})`))
      .limit(1),
    db
      .select({ n: sql<number>`count(*)::int`, avg: sql<number | null>`avg(${reviews.rating})::real` })
      .from(reviews)
      .where(and(eq(reviews.userId, user.id), gte(reviews.createdAt, startsAt), lt(reviews.createdAt, endsAt))),
    db.select({ id: userBadges.badgeId, earnedAt: userBadges.earnedAt }).from(userBadges).where(and(eq(userBadges.userId, user.id), gte(userBadges.earnedAt, startsAt), lt(userBadges.earnedAt, endsAt))),
    db.query.goals.findFirst({ where: and(eq(goals.userId, user.id), eq(goals.year, year)) }),
  ]);

  const mode = Object.fromEntries(byMode.map((m) => [m.mode, m]));
  const minutesRead = Math.round(Number(mode.read?.minutes ?? 0));
  const minutesListened = Math.round(Number(mode.listen?.minutes ?? 0));
  const streakDays = days.filter((d) => Number(d.minutes) >= STREAK_DAY_MINUTES).map((d) => d.date);
  const monthly = Array.from({ length: 12 }, (_, i) => Math.round(Number(months.find((m) => m.month === i + 1)?.minutes ?? 0)));
  const weekly = Array.from({ length: 7 }, (_, i) => Math.round(Number(weekdays.find((w) => w.dow === i + 1)?.minutes ?? 0)));
  const parts = PARTS.map((p) => ({
    ...p,
    minutes: hours.filter((h) => (h.hour >= p.from && h.hour < p.to) || (h.hour + 24 >= p.from && h.hour + 24 < p.to)).reduce((a, h) => a + Number(h.minutes), 0),
  }));
  const topPart = parts.reduce((a, b) => (b.minutes > a.minutes ? b : a));
  const bestMonth = monthly.indexOf(Math.max(...monthly));
  const bestDay = weekly.indexOf(Math.max(...weekly));
  const biggestDay = days.reduce<{ date: string; minutes: number } | null>((a, d) => (!a || Number(d.minutes) > a.minutes ? { date: d.date, minutes: Number(d.minutes) } : a), null);
  const today = localDate(new Date(), user.timezone);

  return {
    year,
    complete: today > to,
    name: user.name.split(" ")[0] ?? user.name,
    totals: {
      minutes: minutesRead + minutesListened,
      minutesRead,
      minutesListened,
      pagesRead: Math.round(Number(mode.read?.pages ?? 0)),
      daysRead: streakDays.length,
      booksFinished: finished.length,
      highlights: hlCount,
      reviews: reviewStats[0]?.n ?? 0,
      averageRating: reviewStats[0]?.avg ? Math.round(Number(reviewStats[0].avg) * 10) / 10 : null,
    },
    longestStreak: longestRun(streakDays),
    monthly,
    bestMonth: monthly[bestMonth]! > 0 ? bestMonth + 1 : null,
    bestWeekday: weekly[bestDay]! > 0 ? WEEKDAYS[bestDay]! : null,
    timeOfDay: topPart.minutes > 0 ? { id: topPart.id, label: topPart.label, share: Math.round((topPart.minutes / Math.max(1, minutesRead + minutesListened)) * 100) } : null,
    biggestDay: biggestDay && biggestDay.minutes > 0 ? { date: biggestDay.date, minutes: Math.round(biggestDay.minutes) } : null,
    topBooks: topBooks.map((b) => ({ ...b, minutes: Math.round(Number(b.minutes)) })),
    topGenres: [...topGenres].map((g) => ({ name: g.name, slug: g.slug, minutes: Math.round(Number(g.minutes)) })),
    topAuthors: [...topAuthors].map((a) => ({ name: a.name, slug: a.slug, minutes: Math.round(Number(a.minutes)) })),
    finished,
    savedLine: savedLine[0] ?? null,
    badges: badges.map((b) => BADGES.find((x) => x.id === b.id)).filter((b): b is (typeof BADGES)[number] => Boolean(b)).map((b) => ({ id: b.id, title: b.title })),
    goal: goal ? { target: goal.targetBooks, done: finished.length } : null,
  };
}

export const wrappedRoutes: FastifyPluginAsync = async (app) => {
  const { db } = app.deps;

  /** Years the reader has any reading time in, newest first. */
  app.get("/me/wrapped", async (req) => {
    const me = await requireUser(req);
    const rows = await db
      .select({ year: sql<number>`extract(year from ${readingSessions.localDate})::int` })
      .from(readingSessions)
      .where(eq(readingSessions.userId, me.id))
      .groupBy(sql`1`)
      .orderBy(desc(sql`1`));
    return { years: rows.map((r) => r.year), current: Number(localDate(new Date(), me.timezone).slice(0, 4)) };
  });

  app.get("/me/wrapped/:year", { config: { rateLimit: { max: 30, timeWindow: "1 minute" } } }, async (req) => {
    const me = await requireUser(req);
    const { year } = z.object({ year: z.coerce.number().int().min(2000).max(2100) }).parse(req.params);
    if (year > Number(localDate(new Date(), me.timezone).slice(0, 4))) throw new HttpError(404, "That year hasn't happened yet.");
    const data = await wrapped(db, me, year);
    await track(db, "wrapped_view", me.id);
    return data;
  });
};
