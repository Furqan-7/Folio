import { FREEZE_EVERY_DAYS, MAX_FREEZES, PLAN_LIMITS, RECAP_AFTER_DAYS, SLEEP_TIMERS, SPEEDS, STARTING_FREEZES, SUBMISSION_LIMITS } from "@folio/shared";
import Link from "next/link";
import type { ReactNode } from "react";

/**
 * The help center's guides. Every limit is read from the same constants the product uses, so a
 * guide can't drift from what Folio really does.
 */
export const HELP_CATEGORIES = [
  { id: "start", title: "Getting started", sub: "Your account, the library and shelves." },
  { id: "read", title: "Reading", sub: "The reader, highlights and offline books." },
  { id: "listen", title: "Listening", sub: "Narration and the player." },
  { id: "ai", title: "Summaries and Ask the book", sub: "AI help that doesn't spoil the ending." },
  { id: "habit", title: "Streaks and goals", sub: "Daily reading, reminders and Wrapped." },
  { id: "people", title: "Friends and clubs", sub: "Profiles, following, clubs and challenges." },
  { id: "account", title: "Account and Premium", sub: "Sign in, privacy, your data and billing." },
  { id: "library", title: "Books and rights", sub: "Sending in a book or reporting one." },
] as const;
export type HelpCategory = (typeof HELP_CATEGORIES)[number]["id"];

export interface HelpArticle {
  slug: string;
  category: HelpCategory;
  title: string;
  summary: string;
  body: ReactNode;
}

const free = PLAN_LIMITS.free;
const speeds = `${SPEEDS[0]}× to ${SPEEDS[SPEEDS.length - 1]}×`;
const timers = SLEEP_TIMERS.filter((t) => t !== "chapter").join(", ");

export const HELP_ARTICLES: HelpArticle[] = [
  {
    slug: "start-reading",
    category: "start",
    title: "Make an account and open your first book",
    summary: "Sign up with email or Google, pick a few genres, and start reading.",
    body: (
      <>
        <ol>
          <li>
            <Link href="/signup">Sign up</Link> with your email address or with Google. If you use email, confirm it from the message we send.
          </li>
          <li>Choose a few genres you like, how many minutes a day you&rsquo;d like to read, and a goal for the year. You can change all of these later.</li>
          <li>
            Open the <Link href="/library">library</Link>, or <Link href="/search">search</Link> by title, author or genre, and press <strong>Read</strong> on a
            book page.
          </li>
        </ol>
        <p>Folio remembers where you stop, down to the paragraph, on every device you sign in on.</p>
      </>
    ),
  },
  {
    slug: "shelves",
    category: "start",
    title: "Shelves: want to read, reading, finished",
    summary: "Keep track of books with four shelves, and find them again under My books.",
    body: (
      <>
        <p>
          Every book page has a shelf button. Put a book on <strong>Want to read</strong>, <strong>Reading</strong>, <strong>Finished</strong> or{" "}
          <strong>Abandoned</strong>. Opening a book puts it on Reading for you.
        </p>
        <p>
          Your shelves are under <Link href="/me/books">My books</Link>. Recommendations on the library page come from the genres you read and like.
        </p>
      </>
    ),
  },
  {
    slug: "reader-settings",
    category: "read",
    title: "Change the theme, font and text size",
    summary: "Dark, sepia or light, with your choice of font, size, spacing and width.",
    body: (
      <>
        <p>
          In the reader, open <strong>Reading settings</strong> (the &ldquo;Aa&rdquo; button at the top). You can pick a dark, sepia or light theme, a
          font, the text size, line spacing and the width of the page. Changes show straight away and are saved to your account.
        </p>
        <p>
          To set what every book opens with, go to <Link href="/settings#reading">Settings → Reading</Link>.
        </p>
        <p>
          The contents button lists the chapters, your bookmarks and your highlights. Select a word and choose <strong>Define</strong> to look it up in the
          dictionary.
        </p>
      </>
    ),
  },
  {
    slug: "highlights-and-notes",
    category: "read",
    title: "Highlights, notes and bookmarks",
    summary: "Mark passages in five colours, add notes, and export them all.",
    body: (
      <>
        <p>
          Select text in the reader to highlight it in one of five colours, or to add a note. Bookmark a page with the bookmark button at the top of the reader. Highlights and notes are
          private: nobody else can see them.
        </p>
        <p>
          All of them are collected under <Link href="/me/notes">Notes</Link>, where you can search them, jump back to the passage, and export everything as a
          Markdown file. A highlight can also be shared as an image card.
        </p>
      </>
    ),
  },
  {
    slug: "offline-reading",
    category: "read",
    title: "Read and listen without a connection",
    summary: `Download books to your device. The free plan keeps up to ${free.downloadBooks} at a time.`,
    body: (
      <>
        <p>
          On a book page, press <strong>Download for offline</strong>. The book&rsquo;s chapters, and its narration if it has any, are saved in your browser
          on this device. Open it from the book page or from <Link href="/me/books">My books</Link> when you&rsquo;re offline.
        </p>
        <ul>
          <li>
            The free plan keeps up to {free.downloadBooks} books per device at a time. Premium has no limit. Remove a download to make room for another.
          </li>
          <li>Reading and listening time while offline still counts toward your streak. It is sent the next time you&rsquo;re online.</li>
          <li>
            See and remove downloads in <Link href="/settings#downloads">Settings → Downloads</Link>.
          </li>
          <li>Private or incognito windows may not keep downloads, and clearing your browser&rsquo;s site data removes them.</li>
        </ul>
      </>
    ),
  },
  {
    slug: "listening",
    category: "listen",
    title: "Listen to a book",
    summary: "AI narration that follows along, or your device's own voice for any book.",
    body: (
      <>
        <p>
          Press <strong>Listen</strong> on a book page or in the reader. Books with AI narration play a recorded AI voice; every other book can be read aloud by
          your device&rsquo;s own voice. Either way, the sentence being read is highlighted and kept in view.
        </p>
        <ul>
          <li>Speed goes from {speeds}. Skip back or forward 15 seconds, or jump between chapters.</li>
          <li>The sleep timer stops after {timers} minutes, or at the end of the chapter.</li>
          <li>The player keeps going as you move around Folio, and works with your lock screen and headphone controls.</li>
          <li>
            Set a default voice and speed in <Link href="/settings#listening">Settings → Listening</Link>.
          </li>
        </ul>
        <p>Narration is always an AI voice, never a recording of a person. It is only made for books that are public domain or licensed for it.</p>
      </>
    ),
  },
  {
    slug: "summaries",
    category: "ai",
    title: "Book summaries",
    summary: "1-minute summaries on every plan; 15-minute and chapter-by-chapter with Premium.",
    body: (
      <>
        <p>
          Books with summaries show them on the book page: a 1-minute summary and key takeaways on the free plan, and a 15-minute summary and a summary of each
          chapter with Premium.
        </p>
        <p>
          Summaries are drafted with AI in fresh words, never copied from the book, and an editor reads and approves every one before it is published. Not
          every book has summaries yet.
        </p>
      </>
    ),
  },
  {
    slug: "ask-the-book",
    category: "ai",
    title: "Ask the book and Explain",
    summary: `Questions answered from what you've read so far. ${free.askPerDay} a day on the free plan.`,
    body: (
      <>
        <p>
          In the reader, open <strong>Ask the book</strong> to ask a question about the story so far: who someone is, why something happened, what a word
          meant. Answers only use the chapters you have reached and link back to the passages they come from, so they won&rsquo;t spoil what comes next.
        </p>
        <p>
          Select any passage and choose <strong>Explain</strong> for a plain-words explanation. The <strong>People and places</strong> list only shows names
          you&rsquo;ve already met.
        </p>
        <p>
          If you come back to a book after {RECAP_AFTER_DAYS} days or more, you&rsquo;ll see a short &ldquo;previously&rdquo; recap of where you left off.
        </p>
        <p>
          The free plan includes {free.askPerDay} questions and explanations a day; Premium has no daily limit. Your questions are private. Answers are written by
          AI and can be wrong.
        </p>
      </>
    ),
  },
  {
    slug: "streaks",
    category: "habit",
    title: "How streaks and freezes work",
    summary: "A day counts after one minute of reading or listening. Freezes cover a missed day.",
    body: (
      <>
        <p>
          Your streak is the number of days in a row you&rsquo;ve read or listened. A day counts once you&rsquo;ve spent at least one minute in a book, counted in
          your own time zone. Time is only counted while the reader is open and in use, or audio is playing.
        </p>
        <h2>Freezes</h2>
        <ul>
          <li>You start with {STARTING_FREEZES} streak freeze. A freeze covers one missed day, so your streak carries on.</li>
          <li>
            Every {FREEZE_EVERY_DAYS} days in a row earns another, up to {MAX_FREEZES} at a time.
          </li>
          <li>Frozen days show as a ring on your heatmap.</li>
        </ul>
        <p>
          Your streak, heatmap, badges and totals are on your <Link href="/me/profile">progress page</Link>.
        </p>
      </>
    ),
  },
  {
    slug: "goals-and-reminders",
    category: "habit",
    title: "Goals and reminders",
    summary: "Set daily minutes and a yearly book goal, and choose how Folio reminds you.",
    body: (
      <>
        <p>
          Set a daily reading goal in minutes in <Link href="/settings#habits">Settings → Reading habit</Link>, and a number of books for the year on your{" "}
          <Link href="/me/profile">progress page</Link>, where you can follow both.
        </p>
        <p>
          In <Link href="/settings#notifications">Settings → Notifications</Link> choose a time for a daily reminder, an evening alert when your streak is at
          risk, and notices about new books from genres and authors you like. Each can reach you in the app, by email, or as a push notification on the phone
          app, or be turned off.
        </p>
      </>
    ),
  },
  {
    slug: "wrapped",
    category: "habit",
    title: "Your year in books (Wrapped)",
    summary: "Your reading year in numbers, shareable as an image.",
    body: (
      <>
        <p>
          <Link href="/me/wrapped">Wrapped</Link> sums up a year: time spent reading and listening, days, your longest streak and biggest day, top books, genres
          and authors, books finished, a line you saved, and more. Everything is counted from your own reading time, in your time zone.
        </p>
        <p>Wrapped is private to you. You can share it as an image card if you choose to.</p>
      </>
    ),
  },
  {
    slug: "profiles-and-privacy",
    category: "people",
    title: "Your profile, following and privacy",
    summary: "Choose whether your profile is public and whether friends see what you read.",
    body: (
      <>
        <p>
          Pick a username in <Link href="/settings#profile">Settings → Profile</Link> and make your profile public if you&rsquo;d like others to see your
          streak, shelves, reviews and badges at your own page. A private profile is only visible to you.
        </p>
        <p>
          Follow readers from their profile or <Link href="/people">find people</Link> by name. Your <Link href="/me/feed">feed</Link> shows what readers you
          follow start, finish, review and earn. Turn off <strong>Share reading activity</strong> in{" "}
          <Link href="/settings#privacy">Settings → Privacy</Link> and you never appear in anyone&rsquo;s feed or leaderboard.
        </p>
        <p>Your notes, highlights and questions are never shown to anyone.</p>
      </>
    ),
  },
  {
    slug: "clubs-and-challenges",
    category: "people",
    title: "Book clubs and challenges",
    summary: "Read a book together, talk about it without spoilers, or set a challenge.",
    body: (
      <>
        <p>
          A <Link href="/clubs">book club</Link> reads one book together. Clubs can be open or invite-only. Members see each other&rsquo;s progress, and posts
          about a chapter stay hidden from members who haven&rsquo;t reached it yet.
        </p>
        <p>
          A <Link href="/challenges">challenge</Link> sets a target in minutes or books between two dates, with friends or a club. Standings use the same
          reading time as your streak.
        </p>
        <p>
          Please keep to the <Link href="/legal/community-guidelines">community guidelines</Link>.
        </p>
      </>
    ),
  },
  {
    slug: "account-and-password",
    category: "account",
    title: "Sign in, password and email",
    summary: "Reset a forgotten password, add one to a Google account, or sign out everywhere.",
    body: (
      <>
        <ul>
          <li>
            Forgot your password? Use <Link href="/forgot-password">reset password</Link> and follow the link we email you.
          </li>
          <li>
            Change your password, or add one to an account you made with Google, in <Link href="/settings#password">Settings → Password</Link>. Changing it signs
            you out on every other device.
          </li>
          <li>Didn&rsquo;t get the confirmation email? Check your spam folder, then ask for another from the notice in the app.</li>
        </ul>
      </>
    ),
  },
  {
    slug: "your-data",
    category: "account",
    title: "Download or delete your data",
    summary: "Get a copy of everything Folio holds about you, or delete your account.",
    body: (
      <>
        <p>
          In <Link href="/settings#privacy">Settings → Privacy</Link>, <strong>Your data</strong> downloads everything Folio holds about you as a JSON file.
        </p>
        <p>
          <Link href="/settings#delete">Delete account</Link> removes your account, shelves, notes, streak and everything else straight away. It can&rsquo;t be
          undone. Any Premium subscription is cancelled first, so you aren&rsquo;t charged again. See the <Link href="/legal/privacy">privacy policy</Link> for what we keep and why.
        </p>
      </>
    ),
  },
  {
    slug: "premium",
    category: "account",
    title: "Premium: what's included and how to cancel",
    summary: "Premium voices, every summary, unlimited questions and downloads.",
    body: (
      <>
        <p>
          Premium adds premium narration voices, 15-minute and chapter-by-chapter summaries, unlimited questions to the book and unlimited downloads. The whole
          library stays free on every plan. Current prices are on the <Link href="/pricing">pricing page</Link>.
        </p>
        <p>
          Manage Premium on the <Link href="/billing">billing page</Link>: see your renewal date, change your card, see payments and invoices, or cancel. When
          you cancel you keep Premium until the end of the period you paid for and aren&rsquo;t charged again.
        </p>
        <p>
          Refunds follow the <Link href="/legal/refunds">refund policy</Link>. For anything else about a payment, <Link href="/contact?topic=billing">contact us</Link>.
        </p>
      </>
    ),
  },
  {
    slug: "submit-a-book",
    category: "library",
    title: "Send in a book",
    summary: `Share your own, public domain or openly licensed book. Up to ${SUBMISSION_LIMITS.perDay} a day.`,
    body: (
      <>
        <p>
          With a confirmed email address, use the <Link href="/submit">submit page</Link> to send an EPUB or PDF with its details and a rights declaration.
          Automatic checks run first; a person then approves it, asks for changes or turns it down, and you&rsquo;re told at each step.
        </p>
        <p>
          The <Link href="/for-authors">For authors</Link> page explains the review, and the{" "}
          <Link href="/legal/submission-guidelines">submission guidelines</Link> list what can and can&rsquo;t be accepted. Follow your books on{" "}
          <Link href="/submissions">your submissions</Link>.
        </p>
      </>
    ),
  },
  {
    slug: "report-a-book",
    category: "library",
    title: "Report a book",
    summary: "Tell us about a copyright problem, wrong details or harmful content.",
    body: (
      <>
        <p>
          Use <strong>Report this book</strong> at the bottom of any book page, or the <Link href="/report">report form</Link>. You don&rsquo;t need an account,
          but without one we need an email address to reply. Choose a reason and tell us what&rsquo;s wrong.
        </p>
        <p>
          The team reviews every report. If a book shouldn&rsquo;t be here it is taken down, and you&rsquo;ll hear back by email. Rights holders can also follow
          the <Link href="/legal/copyright">copyright and takedown policy</Link>.
        </p>
      </>
    ),
  },
];

export const helpArticle = (slug: string) => HELP_ARTICLES.find((a) => a.slug === slug);
export const helpCategory = (id: HelpCategory) => HELP_CATEGORIES.find((c) => c.id === id)!;

/** Short answers for the FAQ on the help center, on top of the landing page's. */
export const HELP_FAQS: { q: string; a: string }[] = [
  {
    q: "Do I need an account to read?",
    a: "You can browse the library and book pages without one. Reading, listening, shelves and your streak need a free account, so your place is saved across devices.",
  },
  {
    q: "Does Folio work on my phone?",
    a: "Yes, in any modern phone browser. Android and iOS apps are built on the same account and will be in the stores later; the download page will link to them.",
  },
  {
    q: "Can I suggest a book?",
    a: "If it is public domain in India and the US, or openly licensed, you can send it in yourself from the submit page. For anything else, write to us from the contact page.",
  },
  {
    q: "Why was my streak reset?",
    a: "A day only counts after a minute of reading or listening in your own time zone, and a missed day with no freeze left ends the streak. Check your time zone in Settings, then contact us if it still looks wrong.",
  },
];
