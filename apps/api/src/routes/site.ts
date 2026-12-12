import { and, contactMessages, desc, eq, isNotNull, isNull, sql, users } from "@folio/db";
import { CONTACT_TOPIC_LABEL, contactSchema } from "@folio/shared";
import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";
import { HttpError, requireAdmin } from "../app";

/** Public pages: library counts for the About page, the contact form, and the admin inbox for it. */
export const siteRoutes: FastifyPluginAsync = async (app) => {
  const { db, mailer, env } = app.deps;

  // Every number on the About page is counted here, from the live library.
  app.get("/site/stats", async (_req, reply) => {
    const [row] = await db.execute<{ books: number; authors: number; languages: number; narrated: number; summarized: number }>(sql`
      select
        count(*)::int as books,
        count(distinct b.author_id)::int as authors,
        count(distinct b.language)::int as languages,
        count(*) filter (where exists (
          select 1 from chapters c join audio_tracks t on t.chapter_id = c.id where c.book_id = b.id
        ))::int as narrated,
        count(*) filter (where exists (
          select 1 from summaries s where s.book_id = b.id and s.status = 'published'
        ))::int as summarized
      from books b
      where b.status = 'published'
    `);
    reply.header("cache-control", "public, max-age=300");
    return row ?? { books: 0, authors: 0, languages: 0, narrated: 0, summarized: 0 };
  });

  app.post("/contact", { config: { rateLimit: { max: 5, timeWindow: "10 minutes" } } }, async (req, reply) => {
    const body = contactSchema.parse(req.body);
    // Bots fill in the hidden field. Answer as if it worked so they don't learn to skip it.
    if (body.website) return reply.code(201).send({ ok: true });
    const [msg] = await db
      .insert(contactMessages)
      .values({ userId: req.user?.id ?? null, name: body.name, email: body.email, topic: body.topic, message: body.message })
      .returning({ id: contactMessages.id });
    if (env.SUPPORT_EMAIL) {
      const who = req.user ? `${body.name} (signed in as ${req.user.email})` : `${body.name} (not signed in)`;
      await mailer
        .send({
          to: env.SUPPORT_EMAIL,
          replyTo: body.email,
          subject: `[Folio contact] ${CONTACT_TOPIC_LABEL[body.topic]}`,
          text: `From: ${who}\nReply to: ${body.email}\nTopic: ${CONTACT_TOPIC_LABEL[body.topic]}\n\n${body.message}\n\nAll messages: ${env.WEB_URL}/admin/messages`,
        })
        .catch((err) => req.log.error({ err }, "contact email failed"));
    }
    return reply.code(201).send({ ok: true, id: msg!.id });
  });

  app.get("/admin/messages", async (req) => {
    await requireAdmin(req);
    const { status } = z.object({ status: z.enum(["open", "handled", "all"]).default("open") }).parse(req.query);
    const where = status === "all" ? undefined : status === "open" ? isNull(contactMessages.handledAt) : isNotNull(contactMessages.handledAt);
    const rows = await db
      .select({
        id: contactMessages.id,
        name: contactMessages.name,
        email: contactMessages.email,
        topic: contactMessages.topic,
        message: contactMessages.message,
        handledAt: contactMessages.handledAt,
        createdAt: contactMessages.createdAt,
        user: { id: users.id, username: users.username, name: users.name },
      })
      .from(contactMessages)
      .leftJoin(users, eq(users.id, contactMessages.userId))
      .where(where)
      .orderBy(desc(contactMessages.createdAt))
      .limit(200);
    const [counts] = await db
      .select({
        open: sql<number>`count(*) filter (where ${contactMessages.handledAt} is null)::int`,
        handled: sql<number>`count(*) filter (where ${contactMessages.handledAt} is not null)::int`,
      })
      .from(contactMessages);
    return { messages: rows.map((r) => ({ ...r, user: r.user?.id ? r.user : null })), counts };
  });

  app.post("/admin/messages/:id/handled", async (req) => {
    await requireAdmin(req);
    const { id } = z.object({ id: z.uuid() }).parse(req.params);
    const { handled } = z.object({ handled: z.boolean() }).parse(req.body);
    const [row] = await db
      .update(contactMessages)
      .set({ handledAt: handled ? new Date() : null })
      .where(and(eq(contactMessages.id, id)))
      .returning({ id: contactMessages.id, handledAt: contactMessages.handledAt });
    if (!row) throw new HttpError(404, "Message not found.");
    return row;
  });
};
