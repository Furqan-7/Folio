# Folio

A library of public domain books to read, listen to and come back to every day. One TypeScript backend
serves the web app and, later, the mobile app.

- Product spec: [`docs/spec.md`](docs/spec.md)
- Design file (every page follows it): [`docs/design.md`](docs/design.md)

## Status

Phase 1 of the spec's build order (Foundation) is in place:

| Area | What works |
| --- | --- |
| Landing page | Hero, sources, features, product deep dive, how it works, streaks, rights, pricing, FAQ, closing |
| Accounts | Sign up, sign in, Google sign in (web redirect and mobile ID token), sign out, sign out everywhere, verify email, forgot and reset password, a basic account page |
| Library rules | India (life + 60) and US (published 96+ years ago) checks on every book, translators included; a book can only be published when it passes |
| Import pipeline | Standard Ebooks (by book URL) and Project Gutenberg (by ebook number, from a mirror, never the main site), as drafts with chapters, cover and an import log |
| Admin panel | Overview counts, books list and search, book editor (metadata, author dates, genres, cover upload), publish, unpublish, take down, imports with retry and logs |
| Legal | Terms, privacy, cookies, refunds, copyright and takedown, submission guidelines, community guidelines: plain-language drafts, not yet reviewed by a lawyer |
| Other | 404, error and maintenance pages |

Reading, listening, summaries, streaks and the mobile app are later phases.

## Layout

```
apps/
  web/      Next.js app: landing, account, legal and admin pages. Proxies /api/* to the API.
  api/      Fastify API: auth, books, admin. Sessions in Postgres.
  worker/   BullMQ worker: imports books from Standard Ebooks and Gutenberg.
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

## Before launch

- Fill in the operator details in `apps/web/app/legal/operator.tsx` (legal name, address, contact
  emails, Grievance Officer, governing city, data region, email provider) and have a lawyer review
  every legal page. Talk to an IP lawyer before paid plans go live.
- Set Premium prices in `packages/shared/src/plans.ts` (they are unset, and the site says so).
