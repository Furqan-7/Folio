import { and, challengeMembers, challenges, clubMembers, clubs, desc, eq, ne, notify, sql, users, type Challenge } from "@folio/db";
import { createChallengeSchema, joinSchema, localDate } from "@folio/shared";
import { randomBytes } from "node:crypto";
import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";
import { HttpError, requireUser } from "../app";
import { track } from "../lib/features";

const idParam = z.object({ id: z.uuid() });

/**
 * Group challenges: read N minutes, or finish N books, between two dates, with friends or a club.
 * Progress is counted from the same reading time and finished shelves as streaks and goals.
 */
export const challengeRoutes: FastifyPluginAsync = async (app) => {
  const { db } = app.deps;

  /** Each member's progress, counted in their own time zone. */
  async function standings(c: Challenge) {
    const progress =
      c.kind === "minutes"
        ? sql<number>`coalesce((select sum(rs.minutes) from reading_sessions rs where rs.user_id = u.id and rs.local_date between ${c.startsOn} and ${c.endsOn}), 0)::real`
        : sql<number>`(select count(*) from user_books ub where ub.user_id = u.id and ub.shelf = 'finished'
                         and (ub.finished_at at time zone u.timezone)::date between ${c.startsOn}::date and ${c.endsOn}::date)::real`;
    const rows = await db.execute<{ id: string; name: string; username: string | null; is_profile_public: boolean; avatar_url: string | null; progress: number }>(sql`
      select u.id, u.name, u.username, u.is_profile_public, u.avatar_url, ${progress} as progress
        from ${challengeMembers} m join ${users} u on u.id = m.user_id
       where m.challenge_id = ${c.id}
       order by progress desc, m.joined_at
       limit 500`);
    return [...rows].map((r, i) => ({
      rank: i + 1,
      id: r.id,
      name: r.name,
      username: r.is_profile_public ? r.username : null,
      avatarUrl: r.avatar_url,
      progress: Math.floor(Number(r.progress)),
      done: Number(r.progress) >= c.target,
    }));
  }

  async function canSee(c: Challenge, userId: string | undefined, invite?: string) {
    if (invite && invite === c.inviteCode) return true;
    if (!userId) return false;
    const member = await db.query.challengeMembers.findFirst({ where: and(eq(challengeMembers.challengeId, c.id), eq(challengeMembers.userId, userId)) });
    if (member) return true;
    if (c.clubId) return Boolean(await db.query.clubMembers.findFirst({ where: and(eq(clubMembers.clubId, c.clubId), eq(clubMembers.userId, userId)) }));
    return false;
  }

  /** The reader's challenges, plus open ones in their clubs. */
  app.get("/me/challenges", async (req) => {
    const me = await requireUser(req);
    const mine = await db
      .select({ c: challenges })
      .from(challengeMembers)
      .innerJoin(challenges, eq(challenges.id, challengeMembers.challengeId))
      .where(eq(challengeMembers.userId, me.id))
      .orderBy(desc(challenges.endsOn))
      .limit(50);
    const today = localDate(new Date(), me.timezone);
    const inClubs = await db
      .select({ id: challenges.id, title: challenges.title, kind: challenges.kind, target: challenges.target, startsOn: challenges.startsOn, endsOn: challenges.endsOn, club: clubs.name, clubSlug: clubs.slug })
      .from(challenges)
      .innerJoin(clubMembers, and(eq(clubMembers.clubId, challenges.clubId), eq(clubMembers.userId, me.id)))
      .innerJoin(clubs, eq(clubs.id, challenges.clubId))
      .where(and(sql`${challenges.endsOn} >= ${today}`, sql`not exists (select 1 from ${challengeMembers} m where m.challenge_id = ${challenges.id} and m.user_id = ${me.id})`))
      .limit(20);
    const out = await Promise.all(
      mine.map(async ({ c }) => {
        const s = await standings(c);
        const you = s.find((r) => r.id === me.id);
        return { ...summary(c, today), members: s.length, you: you ? { rank: you.rank, progress: you.progress, done: you.done } : null };
      }),
    );
    return { challenges: out, open: inClubs };
  });

  app.post("/challenges", { config: { rateLimit: { max: 10, timeWindow: "1 hour" } } }, async (req, reply) => {
    const me = await requireUser(req);
    const input = createChallengeSchema.parse(req.body);
    let clubId: string | null = null;
    let clubName = "";
    if (input.clubSlug) {
      const club = await db.query.clubs.findFirst({ where: eq(clubs.slug, input.clubSlug) });
      if (!club || !(await db.query.clubMembers.findFirst({ where: and(eq(clubMembers.clubId, club.id), eq(clubMembers.userId, me.id)) }))) {
        throw new HttpError(403, "Join the club first.");
      }
      clubId = club.id;
      clubName = club.name;
    }
    const c = await db.transaction(async (tx) => {
      const [row] = await tx
        .insert(challenges)
        .values({ title: input.title, kind: input.kind, target: input.target, startsOn: input.startsOn, endsOn: input.endsOn, clubId, createdByUserId: me.id, inviteCode: randomBytes(6).toString("base64url") })
        .returning();
      await tx.insert(challengeMembers).values({ challengeId: row!.id, userId: me.id });
      return row!;
    });
    if (clubId) {
      const others = await db.select({ userId: clubMembers.userId }).from(clubMembers).where(and(eq(clubMembers.clubId, clubId), ne(clubMembers.userId, me.id))).limit(500);
      for (const o of others) {
        await notify(db, { userId: o.userId, kind: "challenge", title: `New challenge in ${clubName}`, body: c.title, url: `/challenges/${c.id}`, dedupeKey: `challenge:${c.id}` });
      }
    }
    return reply.code(201).send({ challenge: { id: c.id, inviteCode: c.inviteCode } });
  });

  app.get("/challenges/:id", async (req) => {
    const { id } = idParam.parse(req.params);
    const { invite } = joinSchema.parse(req.query);
    const c = await db.query.challenges.findFirst({ where: eq(challenges.id, id) });
    if (!c || !(await canSee(c, req.user?.id, invite))) throw new HttpError(404, "This challenge is private or doesn't exist.");
    const [rows, club] = await Promise.all([standings(c), c.clubId ? db.query.clubs.findFirst({ where: eq(clubs.id, c.clubId), columns: { name: true, slug: true } }) : null]);
    const joined = rows.some((r) => r.id === req.user?.id);
    const today = localDate(new Date(), req.user?.timezone ?? "Asia/Kolkata");
    return {
      challenge: { ...summary(c, today), inviteCode: joined ? c.inviteCode : null, club: club ?? null, mine: c.createdByUserId === req.user?.id },
      joined,
      standings: rows.map(({ id: uid, ...r }) => ({ ...r, you: uid === req.user?.id })),
    };
  });

  app.post("/challenges/:id/join", async (req, reply) => {
    const me = await requireUser(req);
    const { id } = idParam.parse(req.params);
    const { invite } = joinSchema.parse(req.body ?? {});
    const c = await db.query.challenges.findFirst({ where: eq(challenges.id, id) });
    if (!c || !(await canSee(c, me.id, invite))) throw new HttpError(404, "This challenge is private or doesn't exist.");
    if (c.endsOn < localDate(new Date(), me.timezone)) throw new HttpError(400, "This challenge has ended.");
    const [row] = await db.insert(challengeMembers).values({ challengeId: c.id, userId: me.id }).onConflictDoNothing().returning();
    if (row) await track(db, "challenge_join", me.id);
    return reply.code(row ? 201 : 200).send({ ok: true });
  });

  app.delete("/challenges/:id/members/me", async (req) => {
    const me = await requireUser(req);
    const { id } = idParam.parse(req.params);
    await db.delete(challengeMembers).where(and(eq(challengeMembers.challengeId, id), eq(challengeMembers.userId, me.id)));
    // A challenge nobody is in any more goes too.
    await db.delete(challenges).where(and(eq(challenges.id, id), sql`not exists (select 1 from ${challengeMembers} m where m.challenge_id = ${id})`));
    return { ok: true };
  });

  app.delete("/challenges/:id", async (req) => {
    const me = await requireUser(req);
    const { id } = idParam.parse(req.params);
    const c = await db.query.challenges.findFirst({ where: eq(challenges.id, id) });
    if (!c) throw new HttpError(404, "This challenge doesn't exist.");
    if (c.createdByUserId !== me.id) throw new HttpError(403, "Only the person who started it can delete it.");
    await db.delete(challenges).where(eq(challenges.id, id));
    return { ok: true };
  });
};

function summary(c: Challenge, today: string) {
  const state = today < c.startsOn ? "upcoming" : today > c.endsOn ? "ended" : "running";
  const daysLeft = state === "running" ? Math.round((Date.parse(c.endsOn) - Date.parse(today)) / 86_400_000) + 1 : 0;
  return { id: c.id, title: c.title, kind: c.kind, target: c.target, startsOn: c.startsOn, endsOn: c.endsOn, state, daysLeft };
}
