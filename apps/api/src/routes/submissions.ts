import {
  and,
  announceSubmission,
  bookReports,
  bookSubmissions,
  books,
  authors,
  desc,
  eq,
  gte,
  ilike,
  inArray,
  ne,
  or,
  sql,
  users,
  type SubmissionEvent,
} from "@folio/db";
import {
  AUTO_REJECT_CHECKS,
  REPORT_REASONS,
  reportDecisionSchema,
  reportSchema,
  SUBMISSION_FILE_TYPES,
  SUBMISSION_LIMITS,
  submissionDecisionSchema,
  submissionDetailsSchema,
  VOICES,
  type SubmissionDetails,
  type SubmissionFileType,
} from "@folio/shared";
import type { FastifyPluginAsync, FastifyRequest } from "fastify";
import { createHash, randomUUID } from "node:crypto";
import { z } from "zod";
import { HttpError, requireAdmin, requireUser } from "../app";
import { IMAGE_TYPES, looksLikeImage } from "../lib/images";

const idParam = z.object({ id: z.uuid() });

/** The file's type from its first bytes, never from its name or the browser's say-so. */
function sniff(b: Buffer): SubmissionFileType | null {
  if (b.subarray(0, 5).toString("latin1") === "%PDF-") return "pdf";
  // EPUB is a zip whose first entry is the uncompressed "mimetype" file.
  if (b[0] === 0x50 && b[1] === 0x4b && b[2] === 0x03 && b[3] === 0x04 && b.subarray(30, 58).toString("latin1") === "mimetypeapplication/epub+zip") return "epub";
  return null;
}

interface FormFile {
  data: Buffer;
  name: string;
  type: SubmissionFileType;
}
interface FormCover {
  data: Buffer;
  mime: string;
  ext: string;
}

/** Reads the submission form: a JSON "details" field, the book "file" and an optional "cover". */
async function readForm(req: FastifyRequest, fileRequired: boolean): Promise<{ details: SubmissionDetails; file?: FormFile; cover?: FormCover }> {
  if (!req.isMultipart()) throw new HttpError(415, "Send the form as multipart/form-data.");
  let raw: string | undefined;
  let file: FormFile | undefined;
  let cover: FormCover | undefined;
  for await (const part of req.parts({ limits: { fileSize: SUBMISSION_LIMITS.maxFileBytes, files: 2, fields: 4 } })) {
    if (part.type === "field") {
      if (part.fieldname === "details") raw = String(part.value);
      continue;
    }
    const data = await part.toBuffer();
    if (part.file.truncated) {
      throw new HttpError(413, `Files must be ${SUBMISSION_LIMITS.maxFileBytes / 1024 / 1024} MB or smaller.`, {
        [part.fieldname]: "This file is too large.",
      });
    }
    if (part.fieldname === "file" && data.length) {
      const type = sniff(data);
      if (!type) throw new HttpError(400, "Upload the book as an EPUB or PDF file.", { file: "This isn't an EPUB or PDF file." });
      file = { data, type, name: part.filename.slice(0, 200) };
    } else if (part.fieldname === "cover" && data.length) {
      const ext = IMAGE_TYPES[part.mimetype];
      if (!ext || !looksLikeImage(data, ext)) throw new HttpError(400, "Use a JPEG, PNG or WebP image for the cover.", { cover: "Not a JPEG, PNG or WebP image." });
      if (data.length > SUBMISSION_LIMITS.maxCoverBytes) throw new HttpError(413, "The cover must be 5 MB or smaller.", { cover: "This image is too large." });
      cover = { data, mime: part.mimetype, ext };
    }
  }
  if (fileRequired && !file) throw new HttpError(400, "Choose the book file to upload.", { file: "Choose an EPUB or PDF file." });
  let json: unknown;
  try {
    json = JSON.parse(raw ?? "");
  } catch {
    throw new HttpError(400, "The form was incomplete. Reload the page and try again.");
  }
  return { details: submissionDetailsSchema.parse(json), file, cover };
}

function sha256(b: Buffer) {
  return createHash("sha256").update(b).digest("hex");
}

export const submissionRoutes: FastifyPluginAsync = async (app) => {
  const { db, storage, queue, mailer, env } = app.deps;

  const announce = (id: string, event: SubmissionEvent) =>
    announceSubmission(db, mailer, env.WEB_URL, id, event).catch((err) => app.log.error({ err }, "Couldn't announce submission"));

  /** Hands a submission to the worker. If the queue is down it stays "submitted" and an admin can re-run it. */
  async function queueCheck(id: string) {
    try {
      await queue.enqueueSubmission({ kind: "check", submissionId: id });
    } catch (err) {
      app.log.error({ err }, "Could not queue submission check");
    }
  }

  async function store(userId: string, id: string, file?: FormFile, cover?: FormCover) {
    const out: { fileUrl?: string; fileHash?: string; fileType?: SubmissionFileType; fileName?: string; fileSize?: number; coverUrl?: string } = {};
    if (file) {
      const hash = sha256(file.data);
      out.fileUrl = `submissions/${userId}/${id}/${hash.slice(0, 16)}.${file.type}`;
      await storage.putPrivate(out.fileUrl, file.data, SUBMISSION_FILE_TYPES[file.type]);
      Object.assign(out, { fileHash: hash, fileType: file.type, fileName: file.name, fileSize: file.data.length });
    }
    if (cover) {
      out.coverUrl = `submissions/${userId}/${id}/cover-${sha256(cover.data).slice(0, 12)}.${cover.ext}`;
      await storage.putPrivate(out.coverUrl, cover.data, cover.mime);
    }
    return out;
  }

  function columns(d: SubmissionDetails) {
    return {
      title: d.title,
      author: d.author,
      language: d.language,
      genreIds: d.genreIds,
      description: d.description ?? null,
      isbn: d.isbn ?? null,
      rightsType: d.rights.type,
      rightsDetails: d.rights as unknown as Record<string, unknown>,
    };
  }

  async function submittedToday(userId: string) {
    const [row] = await db
      .select({ n: sql<number>`count(*)::int` })
      .from(bookSubmissions)
      .where(and(eq(bookSubmissions.userId, userId), gte(bookSubmissions.createdAt, new Date(Date.now() - 86_400_000))));
    return row?.n ?? 0;
  }

  // ─── Uploader ─────────────────────────────────────────────────────────────

  app.post("/submissions", { config: { rateLimit: { max: 10, timeWindow: "1 minute" } } }, async (req, reply) => {
    const user = await requireUser(req);
    if (!user.emailVerifiedAt) throw new HttpError(403, "Confirm your email address before submitting a book. Check your inbox for the link.");
    if ((await submittedToday(user.id)) >= SUBMISSION_LIMITS.perDay) {
      throw new HttpError(429, `You can submit ${SUBMISSION_LIMITS.perDay} books a day. Try again tomorrow.`);
    }
    const { details, file, cover } = await readForm(req, true);
    const id = randomUUID();
    const stored = await store(user.id, id, file, cover);
    const [row] = await db
      .insert(bookSubmissions)
      .values({ id, userId: user.id, ...columns(details), ...stored, fileUrl: stored.fileUrl! })
      .returning();
    await announce(id, "received");
    await queueCheck(id);
    return reply.code(201).send({ submission: { id: row!.id, status: row!.status } });
  });

  const mine = {
    id: bookSubmissions.id,
    title: bookSubmissions.title,
    author: bookSubmissions.author,
    status: bookSubmissions.status,
    fileType: bookSubmissions.fileType,
    rejectReason: bookSubmissions.rejectReason,
    reviewNote: bookSubmissions.reviewNote,
    createdAt: bookSubmissions.createdAt,
    updatedAt: bookSubmissions.updatedAt,
    bookSlug: books.slug,
    bookStatus: books.status,
  };

  app.get("/me/submissions", async (req) => {
    const user = await requireUser(req);
    const rows = await db
      .select(mine)
      .from(bookSubmissions)
      .leftJoin(books, eq(books.id, bookSubmissions.bookId))
      .where(eq(bookSubmissions.userId, user.id))
      .orderBy(desc(bookSubmissions.createdAt));
    return { submissions: rows, today: await submittedToday(user.id), perDay: SUBMISSION_LIMITS.perDay, emailVerified: !!user.emailVerifiedAt };
  });

  async function loadMine(userId: string, id: string) {
    const sub = await db.query.bookSubmissions.findFirst({ where: and(eq(bookSubmissions.id, id), eq(bookSubmissions.userId, userId)) });
    if (!sub) throw new HttpError(404, "Submission not found.");
    return sub;
  }

  app.get("/me/submissions/:id", async (req) => {
    const user = await requireUser(req);
    const { id } = idParam.parse(req.params);
    const sub = await loadMine(user.id, id);
    const book = sub.bookId ? await db.query.books.findFirst({ where: eq(books.id, sub.bookId), columns: { slug: true, status: true } }) : null;
    const { fileUrl: _f, coverUrl, reviewerId: _r, fileHash: _h, importError: _e, ...rest } = sub;
    return { submission: { ...rest, hasCover: !!coverUrl, checks: sub.checkResults?.checks ?? [], checkResults: undefined, book } };
  });

  /** After "changes requested": send corrected details and, if needed, a new file or cover. */
  app.put("/me/submissions/:id", { config: { rateLimit: { max: 5, timeWindow: "1 minute" } } }, async (req) => {
    const user = await requireUser(req);
    const { id } = idParam.parse(req.params);
    const sub = await loadMine(user.id, id);
    if (sub.status !== "changes_requested") throw new HttpError(409, "You can only change a submission when we've asked for changes.");
    const { details, file, cover } = await readForm(req, false);
    const stored = await store(user.id, id, file, cover);
    await db
      .update(bookSubmissions)
      .set({ ...columns(details), ...stored, status: "submitted", checkResults: null, reviewNote: null })
      .where(eq(bookSubmissions.id, id));
    if (file && sub.fileUrl !== stored.fileUrl) await storage.remove("private", sub.fileUrl);
    if (cover && sub.coverUrl && sub.coverUrl !== stored.coverUrl) await storage.remove("private", sub.coverUrl);
    await announce(id, "received");
    await queueCheck(id);
    return { submission: { id, status: "submitted" } };
  });

  /** Withdraw a submission that hasn't been approved. Its files are deleted. */
  app.delete("/me/submissions/:id", async (req) => {
    const user = await requireUser(req);
    const { id } = idParam.parse(req.params);
    const sub = await loadMine(user.id, id);
    if (sub.status === "approved") throw new HttpError(409, "This book was approved. Write to us if you want it removed from the library.");
    await db.delete(bookSubmissions).where(eq(bookSubmissions.id, id));
    await storage.remove("private", sub.fileUrl);
    if (sub.coverUrl) await storage.remove("private", sub.coverUrl);
    return { ok: true };
  });

  // ─── Reports (anyone, signed in or not) ───────────────────────────────────

  app.post("/reports", { config: { rateLimit: { max: 5, timeWindow: "10 minutes" } } }, async (req, reply) => {
    const body = reportSchema.parse(req.body);
    if (!req.user && !body.contactEmail) {
      throw new HttpError(400, "Give an email address so we can reply.", { contactEmail: "We need a way to reply to you." });
    }
    const book = await db.query.books.findFirst({
      where: and(or(eq(books.slug, body.book), sql`${books.id}::text = ${body.book}`), ne(books.status, "draft")),
      columns: { id: true, title: true },
    });
    if (!book) throw new HttpError(404, "We couldn't find that book.", { book: "Choose a book from the library." });
    await db.insert(bookReports).values({
      userId: req.user?.id ?? null,
      bookId: book.id,
      reason: body.reason,
      details: body.details,
      contactEmail: body.contactEmail ?? null,
    });
    return reply.code(201).send({ ok: true, book: book.title });
  });

  // ─── Admin: submissions ───────────────────────────────────────────────────

  app.get("/admin/submissions", async (req) => {
    await requireAdmin(req);
    const { status } = z.object({ status: z.enum(["open", "all", "in_review", "changes_requested", "approved", "rejected"]).default("open") }).parse(req.query);
    const where =
      status === "all"
        ? undefined
        : status === "open"
          ? inArray(bookSubmissions.status, ["submitted", "checking", "in_review"])
          : eq(bookSubmissions.status, status);
    const rows = await db
      .select({
        id: bookSubmissions.id,
        title: bookSubmissions.title,
        author: bookSubmissions.author,
        status: bookSubmissions.status,
        rightsType: bookSubmissions.rightsType,
        fileType: bookSubmissions.fileType,
        checkResults: bookSubmissions.checkResults,
        createdAt: bookSubmissions.createdAt,
        uploader: users.name,
        uploaderEmail: users.email,
      })
      .from(bookSubmissions)
      .innerJoin(users, eq(users.id, bookSubmissions.userId))
      .where(where)
      .orderBy(desc(bookSubmissions.createdAt))
      .limit(200);
    const counts = await db
      .select({ status: bookSubmissions.status, n: sql<number>`count(*)::int` })
      .from(bookSubmissions)
      .groupBy(bookSubmissions.status);
    return {
      submissions: rows.map(({ checkResults, ...r }) => ({
        ...r,
        checks: (checkResults?.checks ?? []).map((c) => ({ key: c.key, status: c.status })),
      })),
      counts: Object.fromEntries(counts.map((c) => [c.status, c.n])),
    };
  });

  async function loadSubmission(id: string) {
    const sub = await db.query.bookSubmissions.findFirst({ where: eq(bookSubmissions.id, id) });
    if (!sub) throw new HttpError(404, "Submission not found.");
    return sub;
  }

  app.get("/admin/submissions/:id", async (req) => {
    await requireAdmin(req);
    const { id } = idParam.parse(req.params);
    const sub = await loadSubmission(id);
    const [uploader, reviewer, book, similar, previous] = await Promise.all([
      db.query.users.findFirst({
        where: eq(users.id, sub.userId),
        columns: { id: true, name: true, email: true, username: true, emailVerifiedAt: true, createdAt: true },
      }),
      sub.reviewerId ? db.query.users.findFirst({ where: eq(users.id, sub.reviewerId), columns: { name: true } }) : null,
      sub.bookId ? db.query.books.findFirst({ where: eq(books.id, sub.bookId), columns: { id: true, slug: true, status: true, title: true } }) : null,
      // Books with the same title, for the reviewer to compare (the worker's check is stricter).
      db
        .select({ id: books.id, title: books.title, slug: books.slug, status: books.status, author: authors.name })
        .from(books)
        .innerJoin(authors, eq(authors.id, books.authorId))
        .where(ilike(books.title, sub.title))
        .limit(5),
      db
        .select({ status: bookSubmissions.status, n: sql<number>`count(*)::int` })
        .from(bookSubmissions)
        .where(eq(bookSubmissions.userId, sub.userId))
        .groupBy(bookSubmissions.status),
    ]);
    const { fileUrl: _f, coverUrl, ...rest } = sub;
    return {
      submission: { ...rest, hasCover: !!coverUrl },
      uploader: uploader ? { ...uploader, history: Object.fromEntries(previous.map((p) => [p.status, p.n])) } : null,
      reviewer: reviewer?.name ?? null,
      book,
      similar,
      autoReject: AUTO_REJECT_CHECKS,
    };
  });

  /** The uploaded file, for the reviewer to open. Always a download, never shown inline. */
  app.get("/admin/submissions/:id/file", async (req, reply) => {
    await requireAdmin(req);
    const { id } = idParam.parse(req.params);
    const sub = await loadSubmission(id);
    const data = await storage.getPrivate(sub.fileUrl);
    const name = `${sub.title.replace(/[^\w\- ]+/g, "").trim().slice(0, 80) || "submission"}.${sub.fileType}`;
    return reply
      .header("content-type", "application/octet-stream")
      .header("content-disposition", `attachment; filename="${name}"`)
      .header("x-content-type-options", "nosniff")
      .header("cache-control", "private, no-store")
      .send(data);
  });

  app.get("/admin/submissions/:id/cover", async (req, reply) => {
    await requireAdmin(req);
    const { id } = idParam.parse(req.params);
    const sub = await loadSubmission(id);
    if (!sub.coverUrl) throw new HttpError(404, "No cover was uploaded.");
    const ext = sub.coverUrl.split(".").pop()!;
    const mime = Object.entries(IMAGE_TYPES).find(([, e]) => e === ext)?.[0] ?? "application/octet-stream";
    return reply.header("content-type", mime).header("cache-control", "private, no-store").send(await storage.getPrivate(sub.coverUrl));
  });

  app.post("/admin/submissions/:id/decision", async (req) => {
    const admin = await requireAdmin(req);
    const { id } = idParam.parse(req.params);
    const decision = submissionDecisionSchema.parse(req.body);
    const sub = await loadSubmission(id);
    if (sub.status !== "in_review") {
      throw new HttpError(409, sub.status === "checking" || sub.status === "submitted" ? "The automatic checks haven't finished yet." : "This submission has already been decided.");
    }
    const reviewed = { reviewerId: admin.id, reviewedAt: new Date() };

    if (decision.action === "approve") {
      const failed = (sub.checkResults?.checks ?? []).filter((c) => c.status === "fail" && AUTO_REJECT_CHECKS.includes(c.key));
      if (failed.length) throw new HttpError(422, "A check that rules a book out failed. Reject it instead.");
      if (decision.voiceId && !VOICES.some((v) => v.id === decision.voiceId)) throw new HttpError(400, "Choose one of Folio's voices.");
      await db.update(bookSubmissions).set({ status: "approved", importError: null, ...reviewed }).where(eq(bookSubmissions.id, id));
      try {
        await queue.enqueueSubmission({ kind: "import", submissionId: id, summaries: decision.summaries, voiceId: decision.voiceId ?? null });
      } catch (err) {
        app.log.error({ err }, "Could not queue submission import");
        await db.update(bookSubmissions).set({ importError: "Couldn't reach the job queue (Redis). Retry the import." }).where(eq(bookSubmissions.id, id));
      }
      await announce(id, "approved");
    } else if (decision.action === "reject") {
      await db.update(bookSubmissions).set({ status: "rejected", rejectReason: decision.reason, ...reviewed }).where(eq(bookSubmissions.id, id));
      await announce(id, "rejected");
    } else {
      await db.update(bookSubmissions).set({ status: "changes_requested", reviewNote: decision.note, ...reviewed }).where(eq(bookSubmissions.id, id));
      await announce(id, "changes_requested");
    }
    return { submission: await loadSubmission(id).then(({ fileUrl: _f, coverUrl: _c, ...s }) => s) };
  });

  /** Runs the automatic checks again (after a worker outage, or once ClamAV or the AI key is set up). */
  app.post("/admin/submissions/:id/recheck", async (req) => {
    await requireAdmin(req);
    const { id } = idParam.parse(req.params);
    const sub = await loadSubmission(id);
    if (!["submitted", "checking", "in_review"].includes(sub.status)) throw new HttpError(409, "Only open submissions can be checked again.");
    await db.update(bookSubmissions).set({ status: "submitted" }).where(eq(bookSubmissions.id, id));
    try {
      await queue.enqueueSubmission({ kind: "check", submissionId: id });
    } catch {
      throw new HttpError(503, "Couldn't reach the job queue (Redis). Check it is running, then retry.");
    }
    return { ok: true };
  });

  app.post("/admin/submissions/:id/retry-import", async (req) => {
    await requireAdmin(req);
    const { id } = idParam.parse(req.params);
    const { summaries, voiceId } = z.object({ summaries: z.boolean().default(false), voiceId: z.string().max(60).nullish() }).parse(req.body ?? {});
    const sub = await loadSubmission(id);
    if (sub.status !== "approved" || sub.bookId) throw new HttpError(409, "Only an approved submission that isn't in the library yet can be retried.");
    try {
      await queue.enqueueSubmission({ kind: "import", submissionId: id, summaries, voiceId: voiceId ?? null });
    } catch {
      throw new HttpError(503, "Couldn't reach the job queue (Redis). Check it is running, then retry.");
    }
    await db.update(bookSubmissions).set({ importError: null }).where(eq(bookSubmissions.id, id));
    return { ok: true };
  });

  // ─── Admin: reports ───────────────────────────────────────────────────────

  app.get("/admin/reports", async (req) => {
    await requireAdmin(req);
    const { status } = z.object({ status: z.enum(["open", "actioned", "dismissed"]).default("open") }).parse(req.query);
    const rows = await db
      .select({
        id: bookReports.id,
        reason: bookReports.reason,
        details: bookReports.details,
        contactEmail: bookReports.contactEmail,
        status: bookReports.status,
        resolution: bookReports.resolution,
        createdAt: bookReports.createdAt,
        resolvedAt: bookReports.resolvedAt,
        book: { id: books.id, title: books.title, slug: books.slug, status: books.status },
        reporter: { name: users.name, email: users.email },
      })
      .from(bookReports)
      .innerJoin(books, eq(books.id, bookReports.bookId))
      .leftJoin(users, eq(users.id, bookReports.userId))
      .where(eq(bookReports.status, status))
      .orderBy(desc(bookReports.createdAt))
      .limit(200);
    const counts = await db.select({ status: bookReports.status, n: sql<number>`count(*)::int` }).from(bookReports).groupBy(bookReports.status);
    return {
      reports: rows.map((r) => ({ ...r, reasonLabel: REPORT_REASONS[r.reason as keyof typeof REPORT_REASONS] ?? r.reason, reporter: r.reporter?.email ? r.reporter : null })),
      counts: Object.fromEntries(counts.map((c) => [c.status, c.n])),
    };
  });

  /**
   * Take the book down (every open report on it is closed with this one) or dismiss the report. The
   * reporter hears the outcome by email when we have an address.
   */
  app.post("/admin/reports/:id/decision", async (req) => {
    const admin = await requireAdmin(req);
    const { id } = idParam.parse(req.params);
    const decision = reportDecisionSchema.parse(req.body);
    const report = await db.query.bookReports.findFirst({ where: eq(bookReports.id, id) });
    if (!report) throw new HttpError(404, "Report not found.");
    if (report.status !== "open") throw new HttpError(409, "This report has already been handled.");
    const book = await db.query.books.findFirst({ where: eq(books.id, report.bookId), columns: { id: true, title: true, rightsNotes: true } });
    const done = { reviewerId: admin.id, resolvedAt: new Date(), resolution: decision.note ?? null };

    let closed = [report];
    if (decision.action === "take_down") {
      const note = `[${new Date().toISOString().slice(0, 10)}] Taken down after a report (${report.reason}): ${decision.note}`;
      await db
        .update(books)
        .set({ status: "taken_down", rightsNotes: book?.rightsNotes ? `${book.rightsNotes}\n${note}` : note })
        .where(eq(books.id, report.bookId));
      closed = await db
        .update(bookReports)
        .set({ status: "actioned", ...done })
        .where(and(eq(bookReports.bookId, report.bookId), eq(bookReports.status, "open")))
        .returning();
    } else {
      await db.update(bookReports).set({ status: "dismissed", ...done }).where(eq(bookReports.id, id));
    }

    for (const r of closed) {
      const to = r.contactEmail ?? (r.userId ? (await db.query.users.findFirst({ where: eq(users.id, r.userId), columns: { email: true } }))?.email : null);
      if (!to) continue;
      const outcome =
        decision.action === "take_down"
          ? `We've taken “${book?.title}” out of the library while we look into it.`
          : `We looked into it and are keeping “${book?.title}” in the library.${decision.note ? `\n\n${decision.note}` : ""}`;
      await mailer
        .send({ to, subject: `Your report about "${book?.title}"`, text: `Hello,\n\nThank you for your report.\n\n${outcome}\n\nFolio` })
        .catch((err) => app.log.error({ err }, "Couldn't email reporter"));
    }
    return { ok: true, closed: closed.length };
  });
};
