import { eq } from "drizzle-orm";
import { notify } from "./habit";
import { bookSubmissions, books, users } from "./schema";
import type { Db } from "./index";

export interface PlainMailer {
  send(mail: { to: string; subject: string; text: string }): Promise<void>;
}

/** What happened to a submission, for the uploader. "live" is sent once the approved book is public. */
export type SubmissionEvent = "received" | "in_review" | "changes_requested" | "approved" | "rejected" | "live" | "import_failed";

/**
 * Tells the uploader about a change to their submission: an in-app notification and an email.
 * Both are about their own upload, so they go out whatever their reminder settings say.
 */
export async function announceSubmission(db: Db, mailer: PlainMailer, webUrl: string, submissionId: string, event: SubmissionEvent) {
  const sub = await db.query.bookSubmissions.findFirst({ where: eq(bookSubmissions.id, submissionId) });
  if (!sub) return;
  const user = await db.query.users.findFirst({ where: eq(users.id, sub.userId), columns: { id: true, email: true, name: true } });
  if (!user) return;
  const book = sub.bookId ? await db.query.books.findFirst({ where: eq(books.id, sub.bookId), columns: { slug: true } }) : null;

  const t = `“${sub.title}”`;
  const msg: Record<SubmissionEvent, { title: string; body: string }> = {
    received: { title: `We got ${t}`, body: "It's being checked now. You'll hear from us when the checks finish." },
    in_review: { title: `${t} is waiting for review`, body: "It passed the automatic checks. Someone on our team will look at it next." },
    changes_requested: { title: `${t} needs changes`, body: sub.reviewNote ?? "Open your submission to see what to change." },
    approved: { title: `${t} was approved`, body: "It's being added to the library now." },
    rejected: { title: `${t} wasn't accepted`, body: sub.rejectReason ?? "Open your submission to see why." },
    live: { title: `${t} is in the library`, body: "Thank you for adding it. Your name is on its page as “Added by”." },
    import_failed: { title: `${t} is taking longer`, body: "It was approved, but adding it hit a problem. Our team has been told and will retry." },
  };
  const { title, body } = msg[event];
  const url = book && event === "live" ? `/books/${book.slug}` : `/submissions/${sub.id}`;
  await notify(db, {
    userId: user.id,
    kind: "submission",
    title,
    body,
    url,
    dedupeKey: `submission:${sub.id}:${event}:${(sub.updatedAt ?? new Date()).getTime()}`,
  });
  await mailer
    .send({
      to: user.email,
      subject: title.replace(/[“”]/g, '"'),
      text: `Hi ${user.name.split(" ")[0]},\n\n${title}.\n\n${body}\n\n${webUrl}${url}\n\nFolio`,
    })
    .catch((err) => console.error("[submissions] email failed", err));
}
