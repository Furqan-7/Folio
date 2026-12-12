import { and, asc, authors, books, clubMembers, clubPosts, clubs, desc, eq, inArray, notify, sql, userBooks, users, type Club } from "@folio/db";
import { clubPostSchema, createClubSchema, joinSchema, slugify } from "@folio/shared";
import { randomBytes } from "node:crypto";
import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";
import { HttpError, requireUser } from "../app";
import { cardColumns } from "../lib/catalog";
import { track } from "../lib/features";

const slugParam = z.object({ slug: z.string().trim().toLowerCase().max(100) });
const code = () => randomBytes(6).toString("base64url");

/** Book clubs: a book, its members and a discussion that hides chapters a member hasn't reached. */
export const clubRoutes: FastifyPluginAsync = async (app) => {
  const { db } = app.deps;

  const memberCount = sql<number>`(select count(*)::int from ${clubMembers} cm where cm.club_id = ${clubs.id})`;

  async function findClub(slug: string) {
    return (await db.query.clubs.findFirst({ where: eq(clubs.slug, slug) })) ?? null;
  }

  async function membership(clubId: string, userId: string | undefined) {
    if (!userId) return null;
    return (await db.query.clubMembers.findFirst({ where: and(eq(clubMembers.clubId, clubId), eq(clubMembers.userId, userId)) })) ?? null;
  }

  /** Public clubs and, if signed in, the reader's own. */
  app.get("/clubs", async (req) => {
    const { q } = z.object({ q: z.string().trim().max(60).default("") }).parse(req.query);
    const select = { id: clubs.id, slug: clubs.slug, name: clubs.name, description: clubs.description, isPublic: clubs.isPublic, members: memberCount, bookId: clubs.bookId };
    const like = `%${q.replace(/[%_\\]/g, (c) => `\\${c}`)}%`;
    const [open, mine] = await Promise.all([
      db
        .select(select)
        .from(clubs)
        .where(and(eq(clubs.isPublic, true), q ? sql`${clubs.name} ilike ${like}` : undefined))
        .orderBy(desc(memberCount), desc(clubs.createdAt))
        .limit(48),
      req.user
        ? db
            .select({ ...select, role: clubMembers.role })
            .from(clubMembers)
            .innerJoin(clubs, eq(clubs.id, clubMembers.clubId))
            .where(eq(clubMembers.userId, req.user.id))
            .orderBy(desc(clubMembers.joinedAt))
        : [],
    ]);
    const bookIds = [...new Set([...open, ...mine].map((c) => c.bookId).filter((b): b is string => Boolean(b)))];
    const cards = bookIds.length ? await db.select(cardColumns).from(books).innerJoin(authors, eq(authors.id, books.authorId)).where(and(inArray(books.id, bookIds), eq(books.status, "published"))) : [];
    const card = new Map(cards.map((c) => [c.id, c]));
    const withBook = <T extends { bookId: string | null }>({ bookId, ...c }: T) => ({ ...c, book: bookId ? (card.get(bookId) ?? null) : null });
    return { clubs: open.map(withBook), mine: mine.map(withBook) };
  });

  app.post("/clubs", { config: { rateLimit: { max: 10, timeWindow: "1 hour" } } }, async (req, reply) => {
    const me = await requireUser(req);
    const input = createClubSchema.parse(req.body);
    let bookId: string | null = null;
    if (input.bookSlug) {
      const book = await db.query.books.findFirst({ where: and(eq(books.slug, input.bookSlug), eq(books.status, "published")), columns: { id: true } });
      if (!book) throw new HttpError(400, "That book isn't in the library.", { bookSlug: "Choose a book from the library." });
      bookId = book.id;
    }
    const slug = `${slugify(input.name).slice(0, 50) || "club"}-${randomBytes(3).toString("hex")}`;
    const club = await db.transaction(async (tx) => {
      const [c] = await tx.insert(clubs).values({ slug, name: input.name, description: input.description, bookId, ownerId: me.id, isPublic: input.isPublic, inviteCode: code() }).returning();
      await tx.insert(clubMembers).values({ clubId: c!.id, userId: me.id, role: "owner" });
      return c!;
    });
    return reply.code(201).send({ club: { slug: club.slug, inviteCode: club.inviteCode } });
  });

  /**
   * A club. Public clubs are open to anyone; private ones to members and to whoever has the invite
   * code. Posts about chapters the reader hasn't reached come back hidden.
   */
  app.get("/clubs/:slug", async (req) => {
    const { slug } = slugParam.parse(req.params);
    const { invite } = joinSchema.parse(req.query);
    const club = await findClub(slug);
    const mine = club ? await membership(club.id, req.user?.id) : null;
    if (!club || (!club.isPublic && !mine && invite !== club.inviteCode)) throw new HttpError(404, "This club is private or doesn't exist.");

    const [book] = club.bookId ? await db.select(cardColumns).from(books).innerJoin(authors, eq(authors.id, books.authorId)).where(and(eq(books.id, club.bookId), eq(books.status, "published"))) : [];
    const members = await db
      .select({
        id: users.id,
        name: users.name,
        username: users.username,
        isProfilePublic: users.isProfilePublic,
        avatarUrl: users.avatarUrl,
        role: clubMembers.role,
        chapter: club.bookId ? sql<number | null>`(select ub.last_chapter from ${userBooks} ub where ub.user_id = ${users.id} and ub.book_id = ${club.bookId})` : sql<null>`null`,
        percent: club.bookId ? sql<number | null>`(select ub.progress_percent from ${userBooks} ub where ub.user_id = ${users.id} and ub.book_id = ${club.bookId})` : sql<null>`null`,
      })
      .from(clubMembers)
      .innerJoin(users, eq(users.id, clubMembers.userId))
      .where(eq(clubMembers.clubId, club.id))
      .orderBy(asc(clubMembers.joinedAt))
      .limit(500);
    const myChapter = members.find((m) => m.id === req.user?.id)?.chapter ?? 0;
    const finishedBook = mine && club.bookId ? await db.query.userBooks.findFirst({ where: and(eq(userBooks.userId, req.user!.id), eq(userBooks.bookId, club.bookId), eq(userBooks.shelf, "finished")) }) : null;

    const posts = mine
      ? await db
          .select({ id: clubPosts.id, chapter: clubPosts.chapter, text: clubPosts.text, createdAt: clubPosts.createdAt, userId: clubPosts.userId, name: users.name, username: users.username, isProfilePublic: users.isProfilePublic, avatarUrl: users.avatarUrl })
          .from(clubPosts)
          .innerJoin(users, eq(users.id, clubPosts.userId))
          .where(eq(clubPosts.clubId, club.id))
          .orderBy(desc(clubPosts.createdAt), desc(clubPosts.id))
          .limit(100)
      : [];
    // A private profile's username isn't shown to other members.
    const person = <T extends { username: string | null; isProfilePublic: boolean }>({ isProfilePublic, username, ...p }: T) => ({ ...p, username: isProfilePublic ? username : null });

    return {
      club: { slug: club.slug, name: club.name, description: club.description, isPublic: club.isPublic, createdAt: club.createdAt, inviteCode: mine ? club.inviteCode : null },
      book: book ?? null,
      me: mine ? { role: mine.role, chapter: myChapter, finished: Boolean(finishedBook) } : null,
      members: members.map(({ id, ...m }) => ({ ...person(m), you: id === req.user?.id })),
      posts: posts.map(({ userId, ...p }) => {
        const own = userId === req.user?.id;
        const hidden = !own && !finishedBook && p.chapter !== null && p.chapter > (myChapter ?? 0);
        return { ...person(p), text: hidden ? null : p.text, hidden, own, canDelete: own || mine?.role === "owner" };
      }),
    };
  });

  app.post("/clubs/:slug/join", async (req, reply) => {
    const me = await requireUser(req);
    const { slug } = slugParam.parse(req.params);
    const { invite } = joinSchema.parse(req.body ?? {});
    const club = await findClub(slug);
    if (!club || (!club.isPublic && invite !== club.inviteCode)) throw new HttpError(404, "This club is private or doesn't exist.");
    const [row] = await db.insert(clubMembers).values({ clubId: club.id, userId: me.id }).onConflictDoNothing().returning();
    if (row) {
      await notify(db, {
        userId: club.ownerId,
        kind: "club",
        title: `${me.name.split(" ")[0]} joined ${club.name}`,
        body: "Say hello in the discussion.",
        url: `/clubs/${club.slug}`,
        dedupeKey: `club-join:${club.id}:${me.id}`,
      });
    }
    return reply.code(row ? 201 : 200).send({ ok: true });
  });

  app.delete("/clubs/:slug/members/me", async (req) => {
    const me = await requireUser(req);
    const club = await findClub(slugParam.parse(req.params).slug);
    if (!club) throw new HttpError(404, "This club doesn't exist.");
    if (club.ownerId === me.id) throw new HttpError(400, "You started this club. Delete it instead, or hand it on first.");
    await db.delete(clubMembers).where(and(eq(clubMembers.clubId, club.id), eq(clubMembers.userId, me.id)));
    return { ok: true };
  });

  /** The owner can remove a member. */
  app.delete("/clubs/:slug/members/:username", async (req) => {
    const me = await requireUser(req);
    const { slug, username } = slugParam.extend({ username: z.string().trim().toLowerCase().max(40) }).parse(req.params);
    const club = await ownClub(slug, me.id);
    const u = await db.query.users.findFirst({ where: sql`lower(${users.username}) = ${username}`, columns: { id: true } });
    if (!u || u.id === club.ownerId) throw new HttpError(404, "That reader isn't in this club.");
    await db.delete(clubMembers).where(and(eq(clubMembers.clubId, club.id), eq(clubMembers.userId, u.id)));
    return { ok: true };
  });

  app.patch("/clubs/:slug", async (req) => {
    const me = await requireUser(req);
    const club = await ownClub(slugParam.parse(req.params).slug, me.id);
    const input = createClubSchema.partial().extend({ newInvite: z.boolean().optional() }).parse(req.body);
    const [c] = await db
      .update(clubs)
      .set({
        name: input.name ?? club.name,
        description: input.description === undefined ? club.description : input.description,
        isPublic: input.isPublic ?? club.isPublic,
        inviteCode: input.newInvite ? code() : club.inviteCode,
        updatedAt: new Date(),
      })
      .where(eq(clubs.id, club.id))
      .returning();
    return { club: { slug: c!.slug, inviteCode: c!.inviteCode } };
  });

  app.delete("/clubs/:slug", async (req) => {
    const me = await requireUser(req);
    const club = await ownClub(slugParam.parse(req.params).slug, me.id);
    await db.delete(clubs).where(eq(clubs.id, club.id));
    return { ok: true };
  });

  app.post("/clubs/:slug/posts", { config: { rateLimit: { max: 20, timeWindow: "1 minute" } } }, async (req, reply) => {
    const me = await requireUser(req);
    const club = await findClub(slugParam.parse(req.params).slug);
    if (!club || !(await membership(club.id, me.id))) throw new HttpError(403, "Join the club to post.");
    const input = clubPostSchema.parse(req.body);
    const [post] = await db.insert(clubPosts).values({ clubId: club.id, userId: me.id, chapter: input.chapter ?? null, text: input.text }).returning({ id: clubPosts.id });
    await track(db, "club_post", me.id, club.bookId);
    return reply.code(201).send({ post });
  });

  app.delete("/clubs/:slug/posts/:id", async (req) => {
    const me = await requireUser(req);
    const { slug, id } = slugParam.extend({ id: z.uuid() }).parse(req.params);
    const club = await findClub(slug);
    if (!club) throw new HttpError(404, "This club doesn't exist.");
    const post = await db.query.clubPosts.findFirst({ where: and(eq(clubPosts.id, id), eq(clubPosts.clubId, club.id)) });
    if (!post) throw new HttpError(404, "That post is gone.");
    if (post.userId !== me.id && club.ownerId !== me.id) throw new HttpError(403, "Only the writer or the club's owner can remove a post.");
    await db.delete(clubPosts).where(eq(clubPosts.id, id));
    return { ok: true };
  });

  async function ownClub(slug: string, userId: string): Promise<Club> {
    const club = await findClub(slug);
    if (!club) throw new HttpError(404, "This club doesn't exist.");
    if (club.ownerId !== userId) throw new HttpError(403, "Only the club's owner can do that.");
    return club;
  }
};
