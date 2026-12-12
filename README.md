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
| | Admin panel | Overview, books, book editor (metadata, author dates, genres, cover), publish / unpublish / take down, imports with retry and logs |
| | Legal | Terms, privacy, cookies, refunds, copyright and takedown, submission and community guidelines: plain-language drafts, not yet reviewed by a lawyer |
| 2 Read | Library | Browse, search with filters and sort, genres, collections, author pages, book pages with reviews and ratings, shelves (want / reading / finished / abandoned), recommendations from the genres you read |
| | Reader | Chapters, contents, themes (dark, sepia, light), fonts, size, spacing, width; position saved and restored to the paragraph; highlights in four colours with notes; bookmarks; dictionary; notes page with Markdown export |
| 3 Listen | Player | AI narration (OpenAI and ElevenLabs voices, generated per book by an admin) or the device's own voice for any book; the sentence being read is highlighted and kept in view; speed, ±15 s, chapters, sleep timer, autoplay next chapter; keeps playing across pages with a mini player; lock-screen controls; listening position saved |
| | Admin | Per-book audio panel (generate, finish, remove a voice), audio jobs page with retry. Narration is refused until a book passes its rights check |
| 4 AI | Summaries | 1-minute, 15-minute and chapter-by-chapter summaries plus key takeaways, written by Claude from the book's text in Folio's own words; every one waits in a review queue until an admin publishes it; runs of 12+ words copied from the book are flagged; published summaries can be narrated. 15-minute and chapter summaries are Premium (from `PLAN_LIMITS`) |
| | Reading companion | Ask the book (answers from passages up to the reader's chapter, with links back to them, and a daily allowance on the free plan), Explain on any selection, people and places list that only shows names already met, and a "previously" recap after three days away |
| | Admin | AI panel per book (write summaries, build the Ask index, progress), review queue, summary and takeaway / character editors with publish and reject, AI jobs with token counts and retry |

Not built yet: streaks, stats and the mobile app (phase 5), social, payments and Wrapped (phase 6).

## Layout

```
apps/
  web/      Next.js app: landing, account, legal and admin pages. Proxies /api/* to the API.
  api/      Fastify API: auth, books, admin. Sessions in Postgres.
  worker/   BullMQ worker: imports books, generates narration.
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

## Before launch

- Fill in the operator details in `apps/web/app/legal/operator.tsx` (legal name, address, contact
  emails, Grievance Officer, governing city, data region, email provider) and have a lawyer review
  every legal page. Talk to an IP lawyer before paid plans go live.
- Set Premium prices in `packages/shared/src/plans.ts` (they are unset, and the site says so).
