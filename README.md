# Folio

A library of public domain books to read, listen to and come back to every day. One TypeScript backend
serves the web app and, later, the mobile app.

- Product spec: [`docs/spec.md`](docs/spec.md)
- Design file (every page follows it): [`docs/design.md`](docs/design.md)

## Status

Built so far, following the spec's build order:

| Phase | Area | What works |
| --- | --- | --- |
| 1 Foundation | Landing page | Hero, sources, features, product deep dive, how it works, streaks, rights, pricing, FAQ, closing |
| | Accounts | Sign up, sign in, Google sign in (web redirect and mobile ID token), sign out, sign out everywhere, verify email, forgot and reset password |
| | Library rules | India (life + 60) and US (published 96+ years ago) checks on every book, translators included; a book can only be published when it passes |
| | Import pipeline | Standard Ebooks (by book URL) and Project Gutenberg (by ebook number, from a mirror, never the main site), as drafts with chapters, cover and an import log |
| | PDF import | Bulk upload of PDFs with each book's dates; each is converted once into chapters (readers never get the PDF), then checked on a preview page beside the original: rename, split, join or remove chapters before publishing |
| | Admin panel | Overview, books, book editor (metadata, author dates, genres, cover), publish / unpublish / take down, imports with retry and logs |
| | Legal | Terms, privacy, cookies, refunds, copyright and takedown, submission and community guidelines: plain-language drafts, not yet reviewed by a lawyer |
| 2 Read | Library | Browse, search with filters and sort, genres, collections, author pages, book pages with reviews and ratings, shelves (want / reading / finished / abandoned), recommendations from the genres you read |
| | Reader | Chapters, contents, themes (dark, sepia, light), fonts, size, spacing, width; position saved and restored to the paragraph; highlights in four colours with notes; bookmarks; dictionary; notes page with Markdown export |
| 3 Listen | Player | AI narration (OpenAI and ElevenLabs voices, generated per book by an admin) or the device's own voice for any book; the sentence being read is highlighted and kept in view; speed, ±15 s, chapters, sleep timer, autoplay next chapter; keeps playing across pages with a mini player; lock-screen controls; listening position saved |
| | Admin | Per-book audio panel (generate, finish, remove a voice), audio jobs page with retry. Narration is refused until a book passes its rights check |
| 4 AI | Summaries | 1-minute, 15-minute and chapter-by-chapter summaries plus key takeaways, written by Claude from the book's text in Folio's own words; every one waits in a review queue until an admin publishes it; runs of 12+ words copied from the book are flagged; published summaries can be narrated. 15-minute and chapter summaries are Premium (from `PLAN_LIMITS`) |
| | Reading companion | Ask the book (answers from passages up to the reader's chapter, with links back to them, and a daily allowance on the free plan), Explain on any selection, people and places list that only shows names already met, and a "previously" recap after three days away |
| | Admin | AI panel per book (write summaries, build the Ask index, progress), review queue, summary and takeaway / character editors with publish and reject, AI jobs with token counts and retry |
| 5 Habit | Habit | Reading and listening time counted from heartbeats (only while the page is in front and in use, or audio plays), streaks with freezes, a year heatmap with a table view, daily and yearly goals, 13 badges, all-time stats, onboarding (genres, daily minutes, yearly goal) |
| | Notifications | Daily reminder at the reader's time, evening streak alert, new books in genres or authors the reader likes, badge notices; in-app inbox, push to phones (Expo) and email, each switchable in Settings |
| | Offline | Web: download up to the plan's number of books (free 3) into the browser for reading and listening with no connection; reading time is kept and sent later. Mobile: the same, saved on the phone, Wi-Fi only by default |
| | Mobile app | Expo (iOS and Android) in `apps/mobile`: sign in (email or Google), home with streak and today, explore and search, library with shelves and downloads, book pages, reader with position sync, player with lock-screen controls (or the phone's voice), progress with heatmap and badges, notifications, settings, push registration. Social: a Friends tab with the feed and leaderboard, reader search, public profiles with follow, book clubs (join, spoiler-safe discussion by chapter) and group challenges (join, standings), and your year in books. Starting a club or a challenge is web only for now |
| 6 Grow | Accounts | Settings for profile (name, username, photo, bio, favourite genres, public or private), password (change, or add one to a Google account; other devices signed out), reading and listening defaults, privacy (share reading activity or not), download all your data as JSON, delete your account |
| | People | Public profiles at `/u/<username>` (streak, heatmap, time, shelves, reviews, badges), follow and unfollow, followers and following lists, find readers by name |
| | Friends | Feed of what followed readers start, finish, review and earn (last 30 days; readers who turn sharing off never appear), weekly and monthly leaderboard of minutes |
| | Book clubs | Open or invite-only clubs around a book, members' progress, a discussion where posts about a chapter stay hidden from members who haven't reached it, invite links, owner moderation |
| | Challenges | Minutes or books between two dates, with friends (invite link) or a club, standings from the same reading time as streaks |
| | Premium billing | Pricing page with prices read from Stripe and Razorpay, checkout on the provider's page, billing page (plan, renewal, cancel, keep, change card, payment history and invoices), signed and de-duplicated webhooks, plan follows the subscription, failed-payment email and notice |
| | Wrapped | Your year in books at `/me/wrapped`, counted in your own time zone: total time (reading and listening), days, pages, longest streak, biggest day, minutes by month with a table view, best weekday and time of day, top books, genres and authors, books finished, a line you saved, badges and goal; shareable as an image card. Private to you |
| | Submissions | Readers and authors send an EPUB or PDF with a rights declaration (their own book, public domain with dates, or CC0 / CC BY / CC BY-SA); confirmed email and 3 a day; the file stays private. Automatic checks: the file opens, ClamAV virus scan (when set up), duplicates, India and US rights rules checked against Open Library, a Claude content scan (when the key is set), quality (word count, scanned pages). A failed file, virus or copyright check rejects at once with the reason; the rest go to the admin queue to approve (import, publish, optionally queue summaries and narration), reject or ask for changes. Email and in-app notice at every step; "Added by" on the book page |
| | Reports | "Report this book" on every book page and a public report form (no account needed for rights holders); admin list to take a book down (closes every open report on it) or dismiss, with an email to the reporter |
| | Sharing | Highlights and Wrapped as image cards (1080 × 1920 story, 1200 × 675 post), drawn on the device; share sheet where the browser has one, else download |
| | Analytics | Admin → Analytics for 7, 30 or 90 days: readers today / 7 / 30 days, accounts and Premium, readers and time (reading vs listening) per day as charts with a table view, sessions and books finished, live streaks by length, feature use (summaries, Ask, Explain, listening, downloads, sharing, Wrapped, clubs, challenges), weekly sign-up cohorts with 4-week retention, most read books. All counted from Folio's own tables |
| | Monitoring | Sentry for the API, worker (failed jobs) and web (server and browser errors), each only when its DSN is set, with user details, cookies, headers, bodies and query strings turned off. PostHog page and feature analytics in the browser only when `NEXT_PUBLIC_POSTHOG_KEY` is set and the visitor allows it (consent box, "Cookie settings" in every footer, no autocapture or recordings, query strings stripped) |
| | Public pages | About (mission, live library counts, rights rules, team), Download the app (store links and QR codes once `PLAY_STORE_URL` / `APP_STORE_URL` are set; until then it says the apps aren't in the stores), For authors (what you can send, the review steps and checks, what you get), Help center (18 guides whose limits come from the product's own constants, search, FAQ), Contact (form kept in an admin inbox, emailed to `SUPPORT_EMAIL` when set, with replies going to the sender) |

Not built yet: a blog. On mobile, clubs and challenges can be joined but not started yet (use the web). The mobile app has not been released to the
App Store or Google Play: that needs your Apple and Google developer accounts (see "Mobile app").

## Layout

```
apps/
  web/      Next.js app: landing, account, legal and admin pages. Proxies /api/* to the API.
  api/      Fastify API: auth, books, admin. Sessions in Postgres.
  worker/   BullMQ worker: imports books, narration, AI jobs, reminders and alerts.
  mobile/   Expo app for iOS and Android.
packages/
  db/       Drizzle schema, migrations, seed and admin scripts.
  shared/   Copyright rules, plan limits, validation, queue names. Used by every app.
  storage/  Local disk or S3 file storage.
docs/       Spec and design file.
```

## Run it locally

You need Node 22+, pnpm 10, and Postgres 16 with pgvector plus Redis. Docker is the quickest way to
get the services:

```bash
docker compose up -d postgres redis
```

Install, configure and set up the database:

```bash
pnpm install
```

```bash
cp .env.example .env
```

Set `AUTH_SECRET` in `.env` to a long random string, for example the output of `openssl rand -base64 48`.

```bash
pnpm db:migrate
```

```bash
pnpm db:seed
```

Start the web app (port 3000), API (port 4000) and worker together:

```bash
pnpm dev
```

Open http://localhost:3000. In development, emails (verification and password reset links) are
printed to the API's log instead of being sent.

### Make yourself an admin

Sign up on the site, then:

```bash
pnpm admin:grant you@example.com
```

Then open http://localhost:3000/admin, go to Imports, and paste a Standard Ebooks book URL (for
example `https://standardebooks.org/ebooks/jane-austen/pride-and-prejudice`) or a Gutenberg ebook
number. The book arrives as a draft: check its rights panel, add a cover if needed, and publish.

### Importing PDFs

Imports → **PDF files**: drop in several PDFs, and give each its title, author, language, the year
it was first published and the year the author died (and the translator, if any). Those dates drive
the rights check: in 2026 a book can go public in India only if every author and translator died in
1965 or earlier, and in the US only if it was first published in 1930 or earlier. Leave the death
year empty to look it up in Open Library.

Each PDF is stored privately and converted once, by the worker, into the same chapter files every
other book uses, so the reader, highlights, narration and AI features work unchanged. Then open
**Check the conversion** (from the import, or the book's page): it shows what the conversion found,
the rights result, and each chapter's text beside the original PDF. Before the book's first
publication you can rename, split ("start a new chapter here"), join and remove chapters; after it,
only rename, because readers' highlights and places depend on the chapters. Chapters can't be
restructured once a draft has narration, summaries or a search index.

What it can't do:

- **Scans** (pictures of pages, no selectable text) are refused; there is no OCR.
- **Layout** is lost: images, tables, footnotes and columns become plain paragraphs.
- **Hindi and other Devanagari PDFs** often store text badly. The converter puts the vowel sign ि
  back in reading order and rejoins split conjuncts, but letters that a PDF's font draws without
  saying which letter they are can't be recovered: a PDF where more than 1% of characters are like
  that is refused, as is one made with an old non-Unicode font such as Kruti Dev. EPUBs, Unicode
  text or Hindi Wikisource work better for those books.
- The same file can't be imported twice. Limits: 50 MB a file, at most 30% of pages without text.

### Google sign in

Create an OAuth client (Web application) in Google Cloud, add
`http://localhost:3000/api/auth/google/callback` as a redirect URI, and set `GOOGLE_CLIENT_ID` and
`GOOGLE_CLIENT_SECRET`. Until then the Google button says Google sign in isn't switched on yet.

### Storage

`STORAGE_DRIVER=local` keeps files in `.data/storage`, served by the API. For S3 (or MinIO from
`docker compose up -d minio`), set `STORAGE_DRIVER=s3` and the `S3_*` variables in `.env`.

### Narration

Set `OPENAI_API_KEY` and/or `ELEVENLABS_API_KEY` for the worker, then open a published book in the
admin panel and pick a voice in its Audio panel. The worker narrates one chapter at a time and stores
an MP3 and a sentence timing file per chapter next to the book's text. OpenAI voices get timings
spread over each chunk by sentence length; ElevenLabs returns exact timings. Without either key,
listeners still get their device's voice. If public files are served from another origin (a CDN),
allow CORS GET from the web app's origin so the player can read the timing files.

### AI

Set these for **both the API and the worker**:

- `ANTHROPIC_API_KEY` turns on summaries, Ask the book and Explain. `AI_MODEL` picks the Claude
  model (default `claude-opus-5-5`).
- `VOYAGE_API_KEY` (or `OPENAI_API_KEY`, which narration may already use) turns on the passage
  index Ask the book searches. Set `EMBEDDINGS_PROVIDER=voyage` or `openai` when both keys are set
  and you want the second. Changing provider means rebuilding each book's index.

Then open a published book in the admin panel and use its "Summaries and Ask the book" panel: "Write"
drafts everything for review (one Claude call per chapter plus four for the whole book),
"Build" makes the Ask index. Nothing the AI writes about a book is shown to readers until someone
publishes it from the review queue. Answers in Ask the book and Explain go straight to the reader and
say they are AI-written.

### Reminders and push

The worker sends reminders, streak alerts and new-book alerts, so it must be running. It checks
every 5 minutes and never sends the same notice twice.

- Email needs `SMTP_URL` and `MAIL_FROM` set **for the worker** too (it sends from there). Readers
  only get email if they turned it on in Settings and verified their address.
- Push goes through Expo's push service. `EXPO_ACCESS_TOKEN` is optional (needed only if you turn on
  "enhanced push security" in Expo). Tokens a phone no longer accepts are removed automatically.

### Premium billing

Stripe (cards, international) and Razorpay (India: UPI, cards, netbanking) are both supported, over
their REST APIs. Readers pay on the provider's hosted page; Folio never sees card details.

1. **Stripe:** make a "Folio Premium" product with a monthly and a yearly recurring price. Put the
   secret key and the two price IDs in `.env`. Add a webhook endpoint at
   `<API URL>/billing/webhooks/stripe` for `checkout.session.completed`, `customer.subscription.*`,
   `invoice.paid` and `invoice.payment_failed`, and set `STRIPE_WEBHOOK_SECRET`. Turn on the customer
   portal in Stripe so "Change card" works.
2. **Razorpay:** create monthly and yearly plans under Subscriptions, set the key ID, key secret and
   plan IDs, and add a webhook at `<API URL>/billing/webhooks/razorpay` for `subscription.*` events
   with `RAZORPAY_WEBHOOK_SECRET`.

The pricing page shows the prices the providers report (cached 10 minutes); with no provider set up
it says Premium isn't on sale. A reader's plan follows their subscription: Premium while it is
active, trialing, or retrying a failed payment; free once it ends. Cancelling keeps Premium to the
end of the paid period. Deleting an account cancels its subscription immediately first. Every
webhook is checked against its signature and handled once.

Not built: billing inside the mobile app through the App Store and Google Play (Apple and Google
require their own billing for digital subscriptions sold in apps). The app doesn't sell Premium.
Tested against fakes of both providers' APIs, not against live accounts: run one real test-mode
purchase with each provider before launch.

### Book submissions

The worker checks every submission (`apps/worker/src/submissions`). Without `CLAMAV_HOST` the virus
scan is recorded as "not run" and the admin page warns before anyone downloads the file; run
`clamd` (for example the `clamav/clamav` Docker image, port 3310) to switch it on. Without
`ANTHROPIC_API_KEY` the content scan is "not run" too. PDFs are turned into plain text: chapters
come from "Chapter …" headings, or 4,000-word parts when there are none; layout and images are
lost, and scans of pages (no text layer) are refused by the quality check. Uploads go through the
web app's `/api` proxy, whose body limit is raised to 60 MB in `next.config.ts`.

### Public pages

Facts only the business can give stay visible as gaps until they are filled in: the support address
(`OPERATOR.supportEmail` in `apps/web/app/legal/operator.tsx`), the team (`TEAM` in
`apps/web/app/about/page.tsx`) and the store links (`PLAY_STORE_URL`, `APP_STORE_URL`, read by the
web app). Contact messages always land in Admin → Messages; set `SUPPORT_EMAIL` for the API to
email each one there as well.

### Monitoring and analytics

Admin → Analytics needs nothing extra: it counts from the database. For error reports set
`SENTRY_DSN` (API, worker and the web server) and `NEXT_PUBLIC_SENTRY_DSN` (browser, read when the
web app is built). Source maps are not uploaded, so browser stack traces are minified. For product
analytics set `NEXT_PUBLIC_POSTHOG_KEY` (and `NEXT_PUBLIC_POSTHOG_HOST` if you aren't on PostHog's EU
cloud) before building the web app; visitors are asked before anything loads.

### Offline reading (web)

The service worker (`apps/web/public/sw.js`) keeps downloaded books in the browser. Chapter text and
narration are fetched from `PUBLIC_FILES_URL`, so in production the CDN must allow the web origin
(CORS `GET`, plus `Range` for audio).

### Mobile app

```bash
cd apps/mobile
EXPO_PUBLIC_API_URL=http://<your computer's LAN IP>:4000 pnpm dev
```

Open it in Expo Go or a development build. The phone calls the API directly (not through the web
proxy) with a Bearer token, so use your computer's address, not `localhost`.

- **Google sign in:** create iOS and Android OAuth clients in Google Cloud, set
  `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID`, `EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID` (and
  `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`) when building, and add those client IDs to
  `GOOGLE_EXTRA_CLIENT_IDS` on the API. Without them the button is hidden.
- **Push:** run `eas init` once and set `EAS_PROJECT_ID`; push needs a real phone.
- **Release:** `npx eas build --platform all --profile production`, then
  `npx eas submit --platform ios` and `--platform android`. That needs an Expo account, an Apple
  Developer account and a Google Play Console account, store listings, screenshots and privacy
  answers. None of that has been done yet. Bundle id / package: `app.folio.reader` (change it in
  `apps/mobile/app.config.ts` before the first build if you want another).
- `pnpm --filter @folio/mobile typecheck` and `test` run without a phone; `pnpm --filter @folio/mobile
  export` builds the iOS and Android bundles.

## Commands

| Command | What it does |
| --- | --- |
| `pnpm dev` | Web, API and worker in watch mode |
| `pnpm build` | Production builds of all three apps |
| `pnpm typecheck` | TypeScript across the workspace |
| `pnpm test` | Unit and integration tests (the API and worker tests need Postgres running) |
| `pnpm db:generate` | New migration after a schema change |
| `pnpm db:migrate` / `pnpm db:seed` | Apply migrations / add the genre list |
| `pnpm admin:grant <email>` | Give an account admin rights |

## Operations

- **Maintenance mode:** set `MAINTENANCE_MODE=true` for the web app. Every page shows the maintenance
  page with a 503, and `/api/*` answers 503.
- **Behind a proxy:** set `TRUST_PROXY=true` on the API so rate limits see real client IPs.
- **Imports** run one at a time and retry network failures three times with backoff. Failed imports
  can be retried from the admin panel.
- **Narration** jobs retry rate limits and provider outages five times, a minute apart, and keep the
  chapters already done. The admin audio page shows characters sent to the provider for each job.
- **AI** jobs retry rate limits and outages five times, a minute apart; summary jobs keep the chapters
  already done. The review page lists input and output tokens per job. The free plan's daily
  question allowance (`askPerDay` in `PLAN_LIMITS`, 10 for now) resets at midnight IST.
- **Habit:** a day counts toward the streak after 1 minute. Readers start with one freeze, earn one
  every 7 days in a row and hold at most 2; a freeze covers a missed day automatically. Days follow
  the reader's time zone (set at onboarding or in Settings). These rules live in
  `packages/shared/src/habit.ts`.

## Before launch

- Fill in the operator details in `apps/web/app/legal/operator.tsx` (legal name, address, contact
  emails, Grievance Officer, governing city, data region, email provider) and have a lawyer review
  every legal page. Talk to an IP lawyer before paid plans go live.
- Decide Premium prices and create them in Stripe and Razorpay (see "Premium billing"); the site
  shows whatever the providers report and says Premium isn't on sale until then. Make one real
  test-mode purchase with each provider.
