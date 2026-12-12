import Link from "next/link";
import type { ReactNode } from "react";
import { Op } from "./operator";

export interface LegalDoc {
  slug: string;
  title: string;
  summary: string;
  body: ReactNode;
}

const Cookies = () => (
  <div className="mt-5 overflow-x-auto">
    <table className="w-full min-w-[520px] border-collapse text-left text-[13px]">
      <thead>
        <tr className="border-b border-[#232323] font-mono text-[11px] text-[#666]">
          <th className="py-2 pr-4 font-normal">Name</th>
          <th className="py-2 pr-4 font-normal">What it does</th>
          <th className="py-2 pr-4 font-normal">How long</th>
          <th className="py-2 font-normal">Type</th>
        </tr>
      </thead>
      <tbody className="text-[#a8a8a8]">
        <tr className="border-b border-[#1c1c1c] align-top">
          <td className="py-3 pr-4 font-mono text-[12px] text-[#e8e8e8]">folio_session</td>
          <td className="py-3 pr-4">Keeps you signed in. It holds a random key; we store only a scrambled copy of it.</td>
          <td className="py-3 pr-4">30 days, renewed while you use Folio</td>
          <td className="py-3">Strictly necessary</td>
        </tr>
        <tr className="align-top">
          <td className="py-3 pr-4 font-mono text-[12px] text-[#e8e8e8]">folio_oauth</td>
          <td className="py-3 pr-4">Holds a Google sign-in in progress, so nobody else can finish it for you.</td>
          <td className="py-3 pr-4">10 minutes</td>
          <td className="py-3">Strictly necessary</td>
        </tr>
      </tbody>
    </table>
  </div>
);

export const LEGAL_DOCS: LegalDoc[] = [
  {
    slug: "terms",
    title: "Terms of service",
    summary: "The rules for using Folio: your account, the books, payments, and ending your account.",
    body: (
      <>
        <p>
          These terms are an agreement between you and <Op k="legalName" /> (“Folio”, “we”), <Op k="address" />. By making an account or using
          Folio on the web or in our apps, you agree to them. If you don’t agree, please don’t use Folio.
        </p>
        <h2>Your account</h2>
        <ul>
          <li>You can sign up with Google or with an email and password. Keep your password to yourself; you are responsible for what happens on your account.</li>
          <li>You must be 18 or older, or use Folio with the consent of a parent or guardian.</li>
          <li>Give us a real email address. We use it to confirm your account, reset your password and tell you about important changes.</li>
          <li>One person per account. Don’t sell, share or transfer it.</li>
        </ul>
        <h2>The books</h2>
        <p>
          Every book in the library is either in the public domain in India and the United States, or shared under an open license, or shared by
          its rights holder. We check each one before it goes live and record where it came from. Public domain text belongs to everyone; you can
          read it here for free.
        </p>
        <p>
          What we add to a book is ours: the formatting, summaries, recaps, audio narration, answers from “Ask the book”, and the design of the
          app. You may use them for your own reading. Don’t copy them in bulk, resell them or use them to build another service.
        </p>
        <p>
          If you believe a book should not be here, tell us through our <Link href="/legal/copyright">copyright and takedown policy</Link>.
        </p>
        <h2>AI features</h2>
        <p>
          Summaries, recaps, read-aloud voices and “Ask the book” are made with AI. Summaries are checked by an editor before they go live, but AI
          can still get things wrong. Don’t rely on them for exams, legal, medical or other important decisions without checking the book itself.
        </p>
        <h2>Things you can’t do</h2>
        <ul>
          <li>Break the law, or help someone else do it, using Folio.</li>
          <li>Upload or submit books you don’t have the right to share.</li>
          <li>Scrape, crawl or bulk-download Folio, or get around limits, paywalls or security.</li>
          <li>Interfere with Folio or other readers, or try to get into accounts that aren’t yours.</li>
          <li>Post anything our <Link href="/legal/community-guidelines">community guidelines</Link> don’t allow.</li>
        </ul>
        <h2>Free and Premium</h2>
        <p>
          The public domain library is free. Premium, which adds premium voices, every summary length, unlimited questions and downloads, is not on
          sale yet. When it is, prices, billing and renewals will be shown before you pay, and payments will be handled by Razorpay (India), Stripe
          (elsewhere) or the App Store or Google Play (in the apps). Refunds follow our <Link href="/legal/refunds">refund policy</Link>.
        </p>
        <h2>Ending your account</h2>
        <p>
          You can stop using Folio at any time and delete your account yourself from <Link href="/settings#delete">Settings</Link>, or ask us to by
          writing to <Op k="supportEmail" />. We may suspend or close an
          account that breaks these terms. Where we can, we’ll tell you why and give you a chance to respond first.
        </p>
        <h2>Changes and availability</h2>
        <p>
          Folio is changing fast. We may add, change or remove features. We’ll tell you before a change to these terms takes effect if it matters
          to you; continuing to use Folio afterwards means you accept the new terms. We work to keep Folio running, but we can’t promise it will
          never be down or that a given book will always be in the library.
        </p>
        <h2>Liability</h2>
        <p>
          Folio is provided “as is”. To the extent the law allows, we aren’t liable for indirect or consequential losses, and our total liability
          to you is limited to what you paid us in the twelve months before the claim. Nothing in these terms limits rights you have under
          consumer law that can’t be limited.
        </p>
        <h2>Law and disputes</h2>
        <p>
          These terms are governed by the laws of India. Courts in <Op k="governingCity" /> have jurisdiction, unless the law gives you the right
          to bring a claim where you live. Questions: <Op k="supportEmail" />.
        </p>
      </>
    ),
  },
  {
    slug: "privacy",
    title: "Privacy policy",
    summary: "What we collect, why, where it's kept, who we share it with, and your rights under India's DPDP Act.",
    body: (
      <>
        <p>
          This policy explains how <Op k="legalName" /> (“Folio”, “we”) handles your personal data. We collect what we need to run Folio and
          nothing for advertising. We don’t sell your data.
        </p>
        <h2>What we collect</h2>
        <h3>When you make an account</h3>
        <ul>
          <li>Your name and email address.</li>
          <li>If you use a password: a one-way scrambled form of it (we never store the password itself).</li>
          <li>If you use Google: your Google account id, name, email and profile picture, as Google shares them with your permission.</li>
        </ul>
        <h3>When you use Folio</h3>
        <ul>
          <li>Sign-in sessions: when they started, when they were last used, and your browser or app name, so you can sign out of devices.</li>
          <li>Your reading: books on your shelves, where you are in each book, reading and listening time, streaks, goals, highlights, notes and bookmarks.</li>
          <li>What you write or send: reviews, questions to “Ask the book”, book submissions and reports.</li>
          <li>Basic technical logs (IP address, time, the page or action, errors), kept to keep Folio secure and working.</li>
          <li>Which features you use, such as asking the book a question or sharing a card: just the feature, the time and the book, never what you wrote.</li>
          <li>If you allow analytics cookies: which pages and features you use, through PostHog. See the <Link href="/legal/cookies">cookie policy</Link>.</li>
        </ul>
        <h2>Why we use it</h2>
        <ul>
          <li>To run your account and sync your place across devices.</li>
          <li>To send emails you need: confirming your email, resetting your password, and, if you turn them on, reminders.</li>
          <li>To answer “Ask the book” and make recaps for you. Your questions are sent to our AI provider to produce the answer.</li>
          <li>To keep Folio safe: stopping abuse, limiting sign-in attempts and investigating problems.</li>
          <li>To meet legal duties, such as handling copyright complaints.</li>
        </ul>
        <p>We rely on your consent, which you give when you sign up, and on the uses the law allows without consent, such as meeting a legal duty.</p>
        <h2>Who we share it with</h2>
        <p>Only service providers who help us run Folio, under contracts that limit what they may do with it:</p>
        <ul>
          <li>Hosting and storage: our database and file storage, kept in <Op k="dataRegion" />.</li>
          <li>Email delivery: <Op k="emailProvider" />.</li>
          <li>Google, if you choose to sign in with Google.</li>
          <li>
            Our AI providers: Anthropic (Claude) for summaries, answers, explanations and checking submitted books; OpenAI or ElevenLabs for
            narration voices; Voyage AI or OpenAI for searching a book’s text. They receive book text and your question, not your name or email.
          </li>
          <li>Error monitoring (Sentry), when it’s switched on: error reports with no names, emails, cookies or what you wrote.</li>
          <li>Product analytics (PostHog), only if you allow analytics cookies.</li>
          <li>Payment processors (Razorpay, Stripe, Apple, Google), once Premium is on sale. We never see your full card number.</li>
        </ul>
        <p>We also share data when the law requires it, for example a valid court order.</p>
        <h2>How long we keep it</h2>
        <p>
          For as long as you have an account. When you delete your account, we delete your personal data within 30 days, except what the law
          makes us keep (for example payment records) and backups, which are overwritten on a rolling basis.
        </p>
        <h2>Your rights</h2>
        <p>Under India’s Digital Personal Data Protection Act, 2023, you can:</p>
        <ul>
          <li>Ask what personal data we hold about you and how we use it.</li>
          <li>Correct or update it, or ask us to erase it.</li>
          <li>Withdraw your consent at any time. This stops future use, but not what was lawfully done before.</li>
          <li>Nominate someone to exercise your rights if you die or can’t act for yourself.</li>
          <li>Complain to our Grievance Officer, and then to the Data Protection Board of India if you aren’t satisfied.</li>
        </ul>
        <p>
          Write to <Op k="privacyEmail" />. We’ll answer within 30 days. If you’re under 18, we need a parent or guardian’s consent before you use
          Folio.
        </p>
        <h2>Grievance Officer</h2>
        <p>
          <Op k="grievanceOfficer" />, <Op k="legalName" />, <Op k="address" />. Email <Op k="privacyEmail" />.
        </p>
        <h2>Security</h2>
        <p>
          Connections to Folio are encrypted. Passwords are stored only in scrambled form. Sign-in links expire (one hour for password resets) and
          work once. If we learn of a breach that affects you, we’ll tell you and the Data Protection Board as the law requires.
        </p>
        <h2>Cookies</h2>
        <p>
          We use only the cookies Folio needs to work. See our <Link href="/legal/cookies">cookie policy</Link>.
        </p>
        <h2>Changes</h2>
        <p>If we change this policy in a way that matters, we’ll tell you by email or in the app before it takes effect.</p>
      </>
    ),
  },
  {
    slug: "cookies",
    title: "Cookie policy",
    summary: "The cookies Folio sets on the web, and why. Two are needed to sign in; analytics cookies are only set if you agree.",
    body: (
      <>
        <p>
          A cookie is a small file a website stores in your browser. Folio always sets two, only to keep you signed in. Analytics cookies are
          set only if you say yes. We don’t use advertising cookies or cross-site trackers.
        </p>
        <h2>The cookies we set</h2>
        <Cookies />
        <p>
          Both are strictly necessary: without them you can’t sign in. They’re sent only to Folio, can’t be read by scripts on the page, and are
          sent only over secure connections on the live site.
        </p>
        <h2>Analytics, only with your consent</h2>
        <p>
          When Folio turns on product analytics, a box at the bottom of the page asks first. If you choose <strong>Allow analytics</strong>,
          PostHog sets a cookie named <code>ph_…_posthog</code> (kept for up to a year) and counts which pages you visit and which features you
          use. It doesn’t record what you read, write or search for, and doesn’t record your screen. If you choose <strong>No thanks</strong>,
          nothing is loaded and no cookie is set. Your choice is kept in your browser’s local storage, and you can change it any time from{" "}
          <strong>Cookie settings</strong> at the bottom of every page.
        </p>
        <p>
          Separately, Folio counts uses of a few features on its own servers (for example asking the book a question or sharing a card) to see what
          is useful. That uses no cookies, is tied to your account, and never includes what you wrote.
        </p>
        <h2>Controlling cookies</h2>
        <p>
          You can delete or block cookies in your browser’s settings. If you block Folio’s cookies you won’t be able to sign in, but you can still
          read the public pages.
        </p>
      </>
    ),
  },
  {
    slug: "refunds",
    title: "Refund policy",
    summary: "How cancelling and refunds will work for Premium. Premium is not on sale yet.",
    body: (
      <>
        <p>
          <strong>Premium is not on sale yet</strong>, so there is nothing to refund today. This page sets out how cancellations and refunds will
          work, and will be completed with exact terms before Premium goes on sale. The free plan costs nothing and needs no refund.
        </p>
        <h2>Cancelling</h2>
        <ul>
          <li>You’ll be able to cancel a subscription at any time from your account settings, or in the App Store or Google Play if you subscribed there.</li>
          <li>When you cancel, Premium stays on until the end of the period you paid for, then your account moves to the free plan. Your shelves, streaks and notes stay.</li>
        </ul>
        <h2>Refunds</h2>
        <ul>
          <li>The refund window and how refunds are calculated will be stated here, and shown at checkout, before Premium goes on sale.</li>
          <li>If you were charged by mistake, charged twice, or couldn’t use Premium because of a fault on our side, we’ll refund you.</li>
          <li>Refunds go back to the original payment method. How long they take to appear depends on your bank or card.</li>
        </ul>
        <h2>App store purchases</h2>
        <p>
          Subscriptions bought in the iPhone or Android app are billed by Apple or Google, and refunds for them are handled under their rules. We
          can’t issue those refunds ourselves, but we’ll help you ask.
        </p>
        <h2>Contact</h2>
        <p>
          For a billing problem, write to <Op k="supportEmail" /> with the email on your account and the date of the charge.
        </p>
      </>
    ),
  },
  {
    slug: "copyright",
    title: "Copyright and takedown policy",
    summary: "How rights holders report a book, what we do with a report, and how to respond to one.",
    body: (
      <>
        <p>
          Folio only hosts books it has the right to share: books in the public domain in both India and the United States, books under an open
          license, and books their rights holders share with us. We check every book before it goes live. Mistakes can still happen, for example
          with a translation or an edition that is still protected. If you think a book on Folio infringes your rights, tell us and we’ll act
          quickly.
        </p>
        <h2>How to report a book</h2>
        <p>
          Use “Report this book” on the book’s page, or write to <Op k="copyrightEmail" /> with:
        </p>
        <ul>
          <li>The book on Folio (its link or title and author).</li>
          <li>The work you own or represent, and what you believe is infringed (for example the translation, notes, introduction or cover art).</li>
          <li>Why it is still protected, and your connection to it (owner, publisher, agent).</li>
          <li>Your name, address, phone and email.</li>
          <li>A statement that you believe in good faith the use isn’t authorised, and that what you’ve told us is accurate.</li>
          <li>Your signature (typing your full name is enough).</li>
        </ul>
        <h2>What we do</h2>
        <ul>
          <li>We acknowledge your report within 24 hours.</li>
          <li>If the report is clear, we take the book out of the library while we review it. Readers can no longer open it.</li>
          <li>We review the book’s rights record and your report, and resolve it within 15 days. If we need more information we’ll ask.</li>
          <li>We act on orders from a court or an authorised government agency within the time the law sets.</li>
          <li>We keep a record of every report and what we did.</li>
        </ul>
        <h2>If your book was taken down</h2>
        <p>
          If you added the book and believe the report is wrong, for example because the book is in the public domain or you hold the rights,
          write to <Op k="copyrightEmail" /> explaining why, with evidence. We’ll review it and may restore the book. Accounts that repeatedly
          submit infringing books are closed.
        </p>
        <h2>Grievance Officer</h2>
        <p>
          Under India’s IT Rules, you can also raise a complaint with our Grievance Officer: <Op k="grievanceOfficer" />, <Op k="address" />,{" "}
          <Op k="copyrightEmail" />.
        </p>
        <p>Please don’t send false reports. Knowingly misrepresenting that something infringes can make you liable for the harm it causes.</p>
      </>
    ),
  },
  {
    slug: "submission-guidelines",
    title: "Submission guidelines",
    summary: "What books you can add to Folio, the rights rules, how review works, and what gets rejected.",
    body: (
      <>
        <p>
          Readers and authors can add books to Folio from the <Link href="/submit">submit page</Link>. No submitted book goes live until it
          passes automatic checks and a person on our team approves it.
        </p>
        <h2>What you can submit</h2>
        <ul>
          <li>
            <strong>Your own book.</strong> You wrote it and hold the rights, and you’re happy for Folio to host it.
          </li>
          <li>
            <strong>A public domain book.</strong> It must be public domain in both India and the United States: in India, every author and
            translator died more than 60 years ago (counted from the start of the year after death); in the US, it was published 96 or more years
            ago. You’ll be asked for the publication year and the author’s death year.
          </li>
          <li>
            <strong>An openly licensed book.</strong> We accept CC0, CC BY and CC BY-SA, the licenses that allow sharing in any setting.
            You’ll be asked which license and for a link to where the book is published under it, and we credit the book as the license
            requires. Non-commercial and no-derivatives licenses can’t be accepted yet.
          </li>
        </ul>
        <h2>How to submit</h2>
        <ul>
          <li>Upload an EPUB or PDF with the title, author, language, genre, cover and description.</li>
          <li>Choose a rights declaration and tick the box confirming you have the right to share the book.</li>
          <li>Files can be up to 50 MB, and a cover up to 5 MB. A book needs at least 1,000 words of real text.</li>
          <li>You need a confirmed email address, and you can submit up to 3 books a day.</li>
        </ul>
        <h2>How review works</h2>
        <ul>
          <li>Your file is stored privately while it’s reviewed. Nobody else can see it.</li>
          <li>Automatic checks: the file opens and is readable, it’s scanned for viruses, it isn’t already in the library, its rights are checked against India and US rules using Open Library and the dates you gave, and it’s scanned for harmful content.</li>
          <li>A person on our team then reviews the results and your declaration, and approves it, rejects it with a reason, or asks you for changes.</li>
          <li>You’ll get an email and a notification each time the status changes. Approved books show you as “Added by”.</li>
        </ul>
        <h2>What gets rejected</h2>
        <ul>
          <li>Books that fail the copyright check. These are rejected automatically, with the reason.</li>
          <li>Copies from “free PDF” sites, which are usually pirated.</li>
          <li>Modern translations, editions with recent notes or introductions, and cover art that are still protected, even when the original text is old.</li>
          <li>Books borrowed from lending libraries, such as the Internet Archive’s lending library.</li>
          <li>Empty files, scans of blank pages, and badly broken text.</li>
          <li>Content that is illegal, sexually explicit, or promotes violence or hatred.</li>
        </ul>
        <p>
          Submitting a book you don’t have the right to share can lead to your account being closed. See our{" "}
          <Link href="/legal/copyright">copyright and takedown policy</Link>.
        </p>
      </>
    ),
  },
  {
    slug: "community-guidelines",
    title: "Community guidelines",
    summary: "Rules for reviews, profiles, book clubs and other social features.",
    body: (
      <>
        <p>
          Folio is a place to read and talk about books. These rules cover everything you write or share here: reviews,
          public profiles, book club discussions and challenges.
        </p>
        <h2>Be kind</h2>
        <ul>
          <li>Disagree with books and ideas, not with people. No harassment, threats, bullying or personal attacks.</li>
          <li>No hate speech: nothing that attacks people for their religion, caste, race, ethnicity, gender, sexuality, disability or similar.</li>
          <li>No sexual content involving minors, ever. We report it to the authorities.</li>
        </ul>
        <h2>Be useful</h2>
        <ul>
          <li>Review the book, not the author’s private life.</li>
          <li>Mark spoilers. Readers in a club may be at different chapters.</li>
          <li>No spam, ads, links to pirated books, or fake reviews, including reviews of your own book under another account.</li>
        </ul>
        <h2>Respect other people’s rights</h2>
        <ul>
          <li>Quote briefly. Don’t paste long passages of books that are still under copyright.</li>
          <li>Don’t share other people’s personal information.</li>
          <li>Don’t pretend to be someone else.</li>
        </ul>
        <h2>What we do</h2>
        <p>
          Anyone can report a review, profile or message. We may remove content that breaks these rules, and warn, limit or close accounts that do
          so repeatedly or seriously. If we act on your content, we’ll tell you why, and you can ask us to look again by writing to{" "}
          <Op k="supportEmail" />.
        </p>
      </>
    ),
  },
];

export const legalDoc = (slug: string) => LEGAL_DOCS.find((d) => d.slug === slug);
