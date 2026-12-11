# Book reading platform: product spec

Dec 11, 2026 · @Furqan

## Overview

The product is a reading platform, on web and as a mobile app, where people read books, listen to an
AI voice read them aloud, and get short summaries of each book. A GitHub-style streak and reading
profile keeps them coming back every day.

**Core idea:** a large legal library plus a better reading and listening experience than free ebook
sites, with AI on top (summaries, read-aloud, chat with the book).

**Target users:** students and young professionals who want to read more classics and non-fiction,
people who prefer listening while commuting, and readers who want motivation through streaks and
goals.

**Platforms:** web app (Next.js), Android and iOS app (React Native with Expo), one shared backend.

## Content and copyright rules

Only books the platform has the right to use go into the library. Most books are under copyright, and
copying them without permission gets platforms taken down and sued.

### Copyright terms

- India: the author's lifetime plus 60 years from the year of death.
- US: works published in 1930 or earlier are public domain as of 2026.
- Every country is different, so a book can be free in one country and protected in another.

### Allowed content sources

| Source | What it gives | Rules |
| --- | --- | --- |
| Standard Ebooks | Cleanly formatted public domain books | Free to use (CC0) |
| Project Gutenberg | 70,000+ public domain ebooks | Follow their license if their name is kept; use official mirrors or catalog feeds, never scrape the main site |
| Wikisource | Public domain texts | Check each text |
| Creative Commons books (e.g. OpenStax) | Textbooks, indie books | Follow each license (credit, non-commercial terms) |
| Indie authors | Their own books | Written agreement, revenue share or exposure |
| Open Library API, Google Books API | Metadata, covers, descriptions | Show info and link out to buy or borrow; do not host the text |

### Traps to avoid

- Free PDF sites are usually pirated.
- The Internet Archive's lending library is not free to copy (Hachette v. Internet Archive).
- New editions of old books can still be protected: modern translations, annotations, introductions
  and cover art.
- AI audio of a book counts as an audiobook, so only generate it for public domain or licensed books.
- Summaries must be written in original words, never copied chunks of the book.
- User uploads need a takedown process and compliance with India's IT Rules for intermediaries.
- Get a short consult with an IP lawyer before a paid launch.

## Feature list

The product has 11 feature areas. Every feature below is in scope; the build order section says what
to build first.

### 1. Library and discovery

- Large library of public domain and licensed books, with cover, author, genre, length and reading
  time
- Search by title, author and genre, with filters
- Genre and category pages
- Trending and most-read books
- Personal recommendations based on reading history
- Curated collections (e.g. "Classics under 200 pages", "Start here with philosophy")
- Ratings and reviews
- Book detail page: description, summary preview, chapters, read and listen buttons

### 2. Reader

- Clean reader for EPUB and HTML text, split by chapter
- Resume where you left off, synced across phone and web
- Reader settings: font, font size, line spacing, margins
- Themes: light, dark, sepia
- Highlights, notes and bookmarks, plus a page that lists all of them
- Dictionary on long-press, with a simple-English explanation for old words
- Chapter list and progress bar (percent and time left)
- Offline reading after download

### 3. AI read-aloud (audio)

- AI voice reads the whole book, chapter by chapter
- Read-along mode: the sentence being read is highlighted in the text
- Switch between reading and listening without losing your place
- Playback speed 0.75x to 2x
- Sleep timer
- Skip back and forward 15 seconds, jump between chapters
- Choice of voices (male, female, accents)
- Background playback and lock-screen controls
- Offline audio downloads

### 4. Summaries

- Three lengths per book: 1-minute, 15-minute, and chapter-by-chapter
- Key takeaways and important ideas
- Audio version of the summary
- "Previously in this book" recap when a reader returns after a break

### 5. AI book assistant

- "Ask the book": chat about the book you are reading
- Explain a selected passage in simple words
- Character and place list, so readers can look up who someone is
- Chat answers limited to what the reader has already read, so there are no spoilers

### 6. Profile and progress

- GitHub-style streak heatmap of daily reading and listening
- Current streak and longest streak
- Streak freeze, so one missed day does not reset a long streak
- Shelves: currently reading, want to read, finished, abandoned
- Stats: pages read, hours listened, books finished, favourite genres
- Yearly reading goal (e.g. 24 books in 2027)
- Year-end "Wrapped" summary
- Badges and achievements
- Public profile page with a shareable link

### 7. Notifications and habits

- Daily reminder at a time the reader chooses
- Streak-at-risk reminder in the evening
- New book and collection alerts

### 8. Social

- Follow friends and see what they are reading
- Share a highlight as an image card for Instagram or X
- Book clubs and group reading challenges
- Leaderboards among friends

### 9. Accounts and payments

- Sign up and login with Google or email
- Free plan: public domain library, basic voice, short summaries, limited AI chat
- Premium plan: premium voices, all summaries, unlimited AI chat, unlimited downloads
- Subscription billing (Razorpay for India, Stripe for international, app store billing in the
  mobile app)

### 10. Admin and operations

- Admin panel to add books, edit metadata, upload covers
- Pipeline to import books, generate summaries and generate audio
- Review and edit AI summaries before publishing
- Content takedown handling
- Analytics on books, features, retention and streaks
- Error monitoring and logs

### 11. Book submissions

Users and authors can add books, but no book goes live until it passes automatic checks and an admin
approves it.

- Submit form: book file (EPUB or PDF), title, author, language, genre, cover, description
- Rights declaration, required: "I am the author", "This book is public domain" (with publication
  year and author's death year), or "This book has an open license" (with license name and link)
- Checkbox confirming the uploader has the right to share the book
- My submissions page showing the status of each book and the reason if rejected
- Uploader credit on the book page ("Added by")
- "Report this book" button on every book page for copyright or content problems
- Limits: logged-in users only, a few submissions per day, verified email required

**Review process**

1. Submitted: the file is uploaded to a private storage area, not public.
2. Automatic checks: file is valid and readable, virus scan, duplicate check against the library,
   copyright check (ISBN and title lookup in Open Library, author death year and publication year
   against India and US rules), AI content scan for harmful or adult content, quality check (not
   empty, not a scan of blank pages).
3. Admin review: an admin sees the check results and the rights declaration, then approves, rejects
   with a reason, or asks for changes.
4. Approved: the book is imported, summaries and audio are generated, and it goes public.
5. Notify: the uploader gets an email and in-app notification at each status change.

Books that fail the copyright check are rejected automatically, with a message explaining why.

## Tech stack and architecture

The whole stack is TypeScript: one backend serves both the web app and the mobile app.

Heavy work (importing books, generating summaries and audio) runs in a background job worker, so the
API stays fast. Audio and book files are served straight from CloudFront.

| Layer | Choice |
| --- | --- |
| Mobile app | React Native with Expo (Android and iOS), expo-av or react-native-track-player for background audio |
| Web app | Next.js, Tailwind CSS |
| API | Node.js (Express or Fastify), TypeScript |
| Database | PostgreSQL with pgvector, Prisma or Drizzle ORM |
| Queue and jobs | Redis with BullMQ |
| Storage and delivery | AWS S3 and CloudFront |
| Text-to-speech | OpenAI TTS, ElevenLabs or Azure TTS; on-device TTS as a free fallback |
| Summaries and chat | An LLM API with retrieval over chapter embeddings |
| Auth | Google and email login (Auth.js or Clerk) |
| Payments | Razorpay (India), Stripe (international), app store billing |
| Notifications | Expo push notifications |
| Monitoring | Sentry, PostHog for analytics |

## Data model

PostgreSQL holds 14 core tables. `reading_sessions` drives the streak heatmap, stats and progress
sync.

| Table | Key columns | Used for |
| --- | --- | --- |
| users | id, name, email, avatar, plan, timezone, created_at | Accounts and plan |
| books | id, title, author_id, description, cover_url, language, genre_ids, word_count, source, license, is_public_domain | Library |
| authors | id, name, bio, birth_year, death_year | Author pages, copyright check |
| chapters | id, book_id, number, title, text_url, word_count | Reader |
| audio_tracks | id, chapter_id, voice_id, audio_url, duration_sec, timestamps_url | Read-aloud and read-along |
| summaries | id, book_id, chapter_id, length (short, long, chapter), text, audio_url, status | Summaries |
| user_books | user_id, book_id, shelf, progress_percent, last_chapter, last_position, last_mode (read or listen), updated_at | Shelves and resume |
| reading_sessions | id, user_id, book_id, mode, started_at, ended_at, minutes, pages | Streak, stats, goals |
| streaks | user_id, current, longest, last_active_date, freezes_left | Streak counter |
| highlights | id, user_id, book_id, chapter_id, start, end, color, note | Highlights and notes |
| bookmarks | id, user_id, book_id, chapter_id, position | Bookmarks |
| reviews | id, user_id, book_id, rating, text | Ratings and reviews |
| follows | follower_id, following_id | Social |
| goals | user_id, year, target_books | Yearly goal |

The AI chat uses vector embeddings of each chapter's text (pgvector in PostgreSQL), so answers come
from the book itself.

Book submissions add two tables: `book_submissions` (id, user_id, file_url, title, author, cover_url,
rights_type, rights_details, status, check_results, reviewer_id, reject_reason, created_at) and
`book_reports` (id, user_id, book_id, reason, details, status).

## Screens

The product has 14 main app screens, shared between web and mobile, plus the public, account, legal
and extra pages listed below.

| Screen | What it shows |
| --- | --- |
| Onboarding | Pick favourite genres, set daily reading time and yearly goal |
| Home | Continue reading, streak, recommendations, trending, collections |
| Explore | Search, genres, filters, collections |
| Book detail | Cover, description, summary preview, chapters, read and listen buttons, reviews |
| Reader | Book text, settings, highlights, dictionary, read-along highlight |
| Audio player | Play controls, speed, sleep timer, voice, chapter list, mini-player on other screens |
| Summary | 1-minute, 15-minute and chapter summaries, play audio summary |
| Ask the book | Chat about the current book |
| Library | Shelves: currently reading, want to read, finished, abandoned; downloads |
| Notes | All highlights, notes and bookmarks |
| Profile | Streak heatmap, stats, goal, badges, shareable link |
| Social feed | Friends' activity, book clubs, challenges |
| Settings | Account, plan, notifications, reader defaults, downloads |
| Admin panel (web only) | Books, imports, summary review, audio jobs, analytics |

### Public pages

| Page | What it shows |
| --- | --- |
| Landing page | Hero, main features (read, listen, summaries, streaks), app screenshots, pricing preview, FAQ, download buttons, sign up call to action |
| Pricing | Free vs premium plans, monthly and yearly prices |
| About | Mission and team |
| Download app | Play Store and App Store links, QR code |
| For authors | How to submit a book, review process, benefits |
| Help center and FAQ | Common questions, how-to guides |
| Contact | Contact form and support email |
| Blog (optional) | Reading lists, product updates; helps SEO |

### Account pages

| Page | What it shows |
| --- | --- |
| Sign up | Google sign up, email and password, link to terms and privacy |
| Sign in | Google sign in, email and password, forgot password link |
| Forgot password | Email field to get a reset link |
| Reset password | New password form from the email link |
| Verify email | Confirmation after sign up, resend link |
| Edit profile | Name, username, photo, bio, favourite genres |
| Subscription and billing | Current plan, upgrade, cancel, invoices |
| Delete account | Confirm and delete all data (required by Play Store and App Store) |

### Settings page sections

- Account: email, password, connected Google account
- Profile: name, username, photo, bio, public or private profile
- Reading: default font, size, theme, line spacing
- Audio: default voice, default speed, auto-play next chapter
- Notifications: daily reminder time, streak alerts, new book alerts, email on or off
- Downloads: storage used, download over Wi-Fi only, clear downloads
- Subscription: plan and billing
- Privacy: who sees my activity, data export
- Danger zone: log out of all devices, delete account

### Legal pages

| Page | What it covers |
| --- | --- |
| Terms of service | Rules for using the platform, accounts, payments, ending accounts |
| Privacy policy | What data is collected, how it is used and stored, user rights (needed for India's DPDP Act and app stores) |
| Cookie policy | Cookies and analytics used on the web app |
| Refund policy | Subscription refunds (required by Razorpay and Stripe) |
| Copyright and takedown policy | How rights holders report a book and how it is removed |
| Submission guidelines | What books can be submitted, rights rules, what gets rejected |
| Community guidelines | Rules for reviews, book clubs and social features |

### Other app pages

| Page | What it shows |
| --- | --- |
| Submit a book | Submission form with rights declaration |
| My submissions | Status of each submitted book |
| Notifications | All in-app notifications |
| Author page | Author bio and all their books |
| Public profile | Someone's streak, stats and shelves, via shareable link |
| Admin review queue | Pending submissions, check results, approve or reject |
| 404 and error pages | Friendly not found and something went wrong pages |
| Maintenance page | Shown during downtime |

## Design

Every page follows the user's design file, [`design.md`](./design.md), strictly. It was written for
the "Miso" landing page; Folio uses its tokens, building blocks, motion system and rules, with new
objects drawn for a reading product (one per section, never repeated).

## Build order

The whole product is in scope, built in 6 phases. Each phase depends on the one before it, so
finishing one fully before starting the next avoids rework.

1. **Foundation:** monorepo, PostgreSQL schema, auth (Google and email), S3 storage, admin panel, book
   import pipeline for Standard Ebooks and Gutenberg, landing page, sign up, sign in, forgot and
   reset password, verify email, legal pages.
2. **Read:** library, search, book detail, reader with themes and settings, resume and sync, shelves,
   highlights, notes, bookmarks, dictionary.
3. **Listen:** TTS pipeline, audio player, speed, sleep timer, background playback, read-along
   highlighting, switching between reading and listening.
4. **AI:** summaries in three lengths with admin review, audio summaries, "Ask the book" chat with
   pgvector, recap on return.
5. **Habit:** reading sessions tracking, streak heatmap, streak freeze, stats, goals, badges,
   notifications, offline downloads, mobile app release.
6. **Grow:** recommendations, reviews, social feed, book clubs, share cards, payments and premium
   plan, Wrapped, analytics, book submissions with automatic checks and admin review queue, settings,
   help center, error pages.

**Cost note:** a full novel is roughly 500,000+ characters of TTS. Generate audio once per book and
serve the stored file to every user; use the phone's built-in text-to-speech as a free fallback for
less popular books.

## Launch checklist

- [ ] 100+ public domain books imported with summaries and audio
- [ ] Licenses recorded for every book
- [ ] Privacy policy and terms of service
- [ ] Takedown contact page
- [ ] IP lawyer consult before paid plans go live
- [ ] Play Store and App Store listings
