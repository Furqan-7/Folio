import { sql } from "@folio/db";
import { TRACKED_FEATURES } from "@folio/shared";
import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";
import { requireAdmin } from "../app";

const PERIODS = [7, 30, 90] as const;
const COHORT_WEEKS = 8;
const RETENTION_WEEKS = 4;

/**
 * Admin analytics. Every figure is a count over Folio's own tables (reading sessions, accounts,
 * shelves, feature events); nothing is sampled or estimated. Days are UTC days.
 */
export const adminAnalyticsRoutes: FastifyPluginAsync = async (app) => {
  const { db } = app.deps;

  app.get("/analytics", async (req) => {
    await requireAdmin(req);
    const { days } = z.object({ days: z.enum(PERIODS.map(String) as [string, ...string[]]).default("30").transform(Number) }).parse(req.query);
    const since = sql`(current_date - ${days - 1}::int)::timestamptz`;

    const [[readers], daily, [time], [streaks], cohorts, topBooks, features, [listen]] = await Promise.all([
      db.execute<{ accounts: number; newAccounts: number; premium: number; dau: number; wau: number; mau: number }>(sql`
        select
          (select count(*)::int from users) as "accounts",
          (select count(*)::int from users where created_at >= ${since}) as "newAccounts",
          (select count(*)::int from users where plan = 'premium') as "premium",
          (select count(distinct user_id)::int from reading_sessions where started_at >= current_date) as "dau",
          (select count(distinct user_id)::int from reading_sessions where started_at >= current_date - 6) as "wau",
          (select count(distinct user_id)::int from reading_sessions where started_at >= current_date - 29) as "mau"
      `),
      db.execute<{ date: string; readers: number; readMinutes: number; listenMinutes: number; signups: number }>(sql`
        with d as (select generate_series(current_date - ${days - 1}::int, current_date, interval '1 day')::date as day)
        select
          to_char(d.day, 'YYYY-MM-DD') as "date",
          coalesce(s.readers, 0)::int as "readers",
          coalesce(s.read, 0)::float as "readMinutes",
          coalesce(s.listen, 0)::float as "listenMinutes",
          coalesce(u.signups, 0)::int as "signups"
        from d
        left join (
          select (started_at at time zone 'UTC')::date as day,
            count(distinct user_id) as readers,
            sum(minutes) filter (where mode = 'read') as read,
            sum(minutes) filter (where mode = 'listen') as listen
          from reading_sessions where started_at >= ${since} group by 1
        ) s on s.day = d.day
        left join (
          select (created_at at time zone 'UTC')::date as day, count(*) as signups from users where created_at >= ${since} group by 1
        ) u on u.day = d.day
        order by d.day
      `),
      db.execute<{ readMinutes: number; listenMinutes: number; sessions: number; readers: number; finished: number }>(sql`
        select
          coalesce(sum(minutes) filter (where mode = 'read'), 0)::float as "readMinutes",
          coalesce(sum(minutes) filter (where mode = 'listen'), 0)::float as "listenMinutes",
          count(*)::int as "sessions",
          count(distinct user_id)::int as "readers",
          (select count(*)::int from user_books where shelf = 'finished' and finished_at >= ${since}) as "finished"
        from reading_sessions where started_at >= ${since}
      `),
      // A streak is live if the reader was active today or yesterday (their date, so allow two days).
      db.execute<{ live: number; d1: number; d7: number; d30: number; d100: number; longest: number; withFreeze: number }>(sql`
        select
          count(*) filter (where live)::int as "live",
          count(*) filter (where live and current between 1 and 6)::int as "d1",
          count(*) filter (where live and current between 7 and 29)::int as "d7",
          count(*) filter (where live and current between 30 and 99)::int as "d30",
          count(*) filter (where live and current >= 100)::int as "d100",
          coalesce(max(longest), 0)::int as "longest",
          count(*) filter (where live and freezes_left > 0)::int as "withFreeze"
        from (select *, current > 0 and last_active_date >= current_date - 2 as live from streaks) s
      `),
      // Weekly sign-up cohorts: the share of each cohort that read or listened in each later week.
      db.execute<{ week: string; size: number; w1: number | null; w2: number | null; w3: number | null; w4: number | null }>(sql`
        with c as (
          select id, date_trunc('week', created_at) as week from users
          where created_at >= date_trunc('week', now()) - interval '${sql.raw(String(COHORT_WEEKS))} weeks'
        )
        select
          to_char(c.week, 'YYYY-MM-DD') as "week",
          count(*)::int as "size",
          ${sql.join(
            Array.from({ length: RETENTION_WEEKS }, (_, i) => i + 1).map(
              (k) => sql`case when c.week + interval '${sql.raw(String(k + 1))} weeks' <= now()
                then count(*) filter (where exists (
                  select 1 from reading_sessions r where r.user_id = c.id
                  and r.started_at >= c.week + interval '${sql.raw(String(k))} weeks'
                  and r.started_at < c.week + interval '${sql.raw(String(k + 1))} weeks'
                ))::int end as ${sql.identifier(`w${k}`)}`,
            ),
            sql`, `,
          )}
        from c group by c.week order by c.week
      `),
      db.execute<{ slug: string; title: string; readers: number; minutes: number; listenMinutes: number; finished: number }>(sql`
        select b.slug, b.title,
          count(distinct r.user_id)::int as "readers",
          sum(r.minutes)::float as "minutes",
          coalesce(sum(r.minutes) filter (where r.mode = 'listen'), 0)::float as "listenMinutes",
          (select count(*)::int from user_books ub where ub.book_id = b.id and ub.shelf = 'finished' and ub.finished_at >= ${since}) as "finished"
        from reading_sessions r join books b on b.id = r.book_id
        where r.started_at >= ${since}
        group by b.id order by sum(r.minutes) desc limit 10
      `),
      db.execute<{ feature: string; uses: number; readers: number }>(sql`
        select feature, count(*)::int as "uses", count(distinct user_id)::int as "readers"
        from feature_events where created_at >= ${since} group by feature
      `),
      db.execute<{ uses: number; readers: number }>(sql`
        select count(*)::int as "uses", count(distinct user_id)::int as "readers"
        from reading_sessions where mode = 'listen' and started_at >= ${since}
      `),
    ]);

    const byFeature = new Map(features.map((f) => [f.feature, f]));
    return {
      days,
      readers,
      daily,
      time,
      streaks,
      cohorts,
      topBooks,
      // "listen" is counted from listening sessions; the rest from feature events.
      features: TRACKED_FEATURES.map((f) => (f === "listen" ? { feature: f, uses: listen!.uses, readers: listen!.readers } : { feature: f, uses: byFeature.get(f)?.uses ?? 0, readers: byFeature.get(f)?.readers ?? 0 })),
    };
  });
};
