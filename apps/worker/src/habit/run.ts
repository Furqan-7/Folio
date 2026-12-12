import {
  and,
  books,
  desc,
  eq,
  getStreak,
  gt,
  inArray,
  notify,
  pushTokens,
  sql,
  userBooks,
  users,
  type Db,
  type NewNotification,
} from "@folio/db";
import {
  HABIT_TICK_MINUTES,
  localDate,
  localTime,
  notificationSettingsSchema,
  STREAK_RISK_HOUR,
  viewStreak,
  type HabitJobData,
  type NotificationSettings,
} from "@folio/shared";
import type { Mailer, Pusher } from "./deliver";

export interface HabitCtx {
  db: Db;
  pusher: Pusher;
  mailer: Mailer;
  webUrl: string;
}

/** A reminder counts as due for this long after its time, so a late or skipped tick still sends it once. */
const DUE_WINDOW_MINUTES = HABIT_TICK_MINUTES * 6;

interface Recipient {
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
  settings: NotificationSettings;
}

/** Saves the notification and, if it is new, sends it by push and email as the reader chose. */
async function deliver(ctx: HabitCtx, r: Recipient, n: Omit<NewNotification, "userId">): Promise<boolean> {
  const row = await notify(ctx.db, { ...n, userId: r.id });
  if (!row) return false;
  if (r.settings.push) {
    const tokens = await ctx.db.select({ token: pushTokens.token }).from(pushTokens).where(eq(pushTokens.userId, r.id));
    if (tokens.length) {
      try {
        const { invalidTokens } = await ctx.pusher.send(tokens.map((t) => ({ to: t.token, title: n.title, body: n.body, data: { url: n.url ?? null } })));
        if (invalidTokens.length) await ctx.db.delete(pushTokens).where(inArray(pushTokens.token, invalidTokens));
      } catch (err) {
        console.warn(`[habit] push failed for ${r.id}: ${(err as Error).message}`);
      }
    }
  }
  if (r.settings.email && r.emailVerified) {
    const link = n.url ? `${ctx.webUrl}${n.url}` : ctx.webUrl;
    try {
      await ctx.mailer.send({
        to: r.email,
        subject: n.title,
        text: `Hi ${r.name},\n\n${n.body}\n\n${link}\n\nYou get these because email reminders are on. Turn them off in Settings, Notifications: ${ctx.webUrl}/settings#notifications`,
      });
    } catch (err) {
      console.warn(`[habit] email failed for ${r.id}: ${(err as Error).message}`);
    }
  }
  return true;
}

function minutesSince(now: { hour: number; minute: number }, hhmm: string) {
  const [h, m] = hhmm.split(":").map(Number) as [number, number];
  return now.hour * 60 + now.minute - (h * 60 + m);
}

/** One pass over readers: daily reminders at their chosen time, and streak-at-risk in the evening. */
export async function runTick(ctx: HabitCtx, now = new Date()) {
  let sent = 0;
  let after = "00000000-0000-0000-0000-000000000000";
  for (;;) {
    const batch = await ctx.db
      .select({ id: users.id, name: users.name, email: users.email, emailVerifiedAt: users.emailVerifiedAt, timezone: users.timezone, preferences: users.preferences })
      .from(users)
      .where(gt(users.id, after))
      .orderBy(users.id)
      .limit(500);
    if (!batch.length) break;
    after = batch.at(-1)!.id;
    for (const u of batch) {
      const settings = notificationSettingsSchema.parse(u.preferences?.notifications ?? {});
      if (!settings.reminderTime && !settings.streakAlerts) continue;
      const r: Recipient = { id: u.id, name: u.name, email: u.email, emailVerified: !!u.emailVerifiedAt, settings };
      const today = localDate(now, u.timezone);
      const time = localTime(now, u.timezone);
      const streak = viewStreak(await getStreak(ctx.db, u.id), today);
      if (streak.doneToday) continue;

      if (settings.reminderTime) {
        const since = minutesSince(time, settings.reminderTime);
        if (since >= 0 && since < DUE_WINDOW_MINUTES) {
          const last = await ctx.db
            .select({ slug: books.slug, title: books.title })
            .from(userBooks)
            .innerJoin(books, eq(books.id, userBooks.bookId))
            .where(and(eq(userBooks.userId, u.id), eq(userBooks.shelf, "reading"), eq(books.status, "published")))
            .orderBy(desc(userBooks.updatedAt))
            .limit(1);
          const book = last[0];
          const body = streak.current > 0
            ? `Keep your ${streak.current}-day streak going${book ? ` with ${book.title}` : ""}.`
            : book
              ? `${book.title} is where you left it.`
              : "Pick something from the library and read for a few minutes.";
          if (await deliver(ctx, r, { kind: "reminder", title: "Time to read", body, url: book ? `/read/${book.slug}` : "/library", dedupeKey: `reminder:${today}` })) sent++;
        }
      }

      if (settings.streakAlerts && streak.atRisk && streak.current >= 2 && time.hour >= STREAK_RISK_HOUR) {
        const body = streak.freezesNeeded
          ? `Read today to keep your ${streak.current}-day streak. It will use ${streak.freezesNeeded === 1 ? "a freeze" : `${streak.freezesNeeded} freezes`} for the days missed.`
          : `Your ${streak.current}-day streak ends at midnight. A few minutes of reading or listening keeps it.`;
        if (await deliver(ctx, r, { kind: "streak_risk", title: "Your streak is at risk", body, url: "/me/profile", dedupeKey: `streak_risk:${today}` })) sent++;
      }
    }
  }
  return { sent };
}

/**
 * A book went live: tell readers who want new book alerts and are likely to care, meaning one of
 * their favourite genres matches, or they have another book by the same author on a shelf.
 */
export async function runNewBook(ctx: HabitCtx, bookId: string) {
  const book = await ctx.db.query.books.findFirst({ where: and(eq(books.id, bookId), eq(books.status, "published")) });
  if (!book) return { sent: 0 };
  const author = book.authorId ? await ctx.db.query.authors.findFirst({ where: (a, { eq: e }) => e(a.id, book.authorId!) }) : null;
  const genreIds = book.genreIds.length ? book.genreIds : [-1];
  const rows = await ctx.db
    .select({ id: users.id, name: users.name, email: users.email, emailVerifiedAt: users.emailVerifiedAt, preferences: users.preferences })
    .from(users)
    .where(
      sql`(${users.favouriteGenreIds} && ${sql.raw(`ARRAY[${genreIds.map(Number).join(",")}]::integer[]`)}
        or exists (select 1 from ${userBooks} ub join ${books} b on b.id = ub.book_id
                   where ub.user_id = ${users.id} and b.author_id = ${book.authorId} and b.id <> ${book.id}))`,
    );
  let sent = 0;
  for (const u of rows) {
    const settings = notificationSettingsSchema.parse(u.preferences?.notifications ?? {});
    if (!settings.newBookAlerts) continue;
    const r: Recipient = { id: u.id, name: u.name, email: u.email, emailVerified: !!u.emailVerifiedAt, settings };
    const body = author ? `${book.title} by ${author.name} is now in the library.` : `${book.title} is now in the library.`;
    if (await deliver(ctx, r, { kind: "new_book", title: "New in the library", body, url: `/books/${book.slug}`, dedupeKey: `new_book:${book.id}` })) sent++;
  }
  return { sent };
}

export async function runHabit(ctx: HabitCtx, data: HabitJobData) {
  return data.kind === "tick" ? runTick(ctx) : runNewBook(ctx, data.bookId);
}
