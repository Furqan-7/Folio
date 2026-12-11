import { and, asc, authors, books, desc, eq, genres, gte, ilike, isNotNull, lte, or, sql, type Db, type SQL } from "@folio/db";
import { LENGTH_FILTERS, type CollectionRule, type LibrarySearch } from "@folio/shared";

/** Readers: everyone who has the book on a shelf. */
export const readersSql = sql<number>`(select count(*) from user_books ub where ub.book_id = ${books.id})`.mapWith(Number);
export const ratingSql = sql<number | null>`(select round(avg(r.rating)::numeric, 1) from reviews r where r.book_id = ${books.id})`.mapWith(
  (v) => (v === null ? null : Number(v)),
);
export const ratingCountSql = sql<number>`(select count(*) from reviews r where r.book_id = ${books.id})`.mapWith(Number);
/** Distinct readers with a session in the last 30 days. */
const recentReadersSql = sql<number>`(select count(distinct rs.user_id) from reading_sessions rs where rs.book_id = ${books.id} and rs.started_at > now() - interval '30 days')`;

/** What a book shows on a card: the same everywhere in the library. */
export const cardColumns = {
  id: books.id,
  slug: books.slug,
  title: books.title,
  subtitle: books.subtitle,
  coverUrl: books.coverUrl,
  readingMinutes: books.readingMinutes,
  wordCount: books.wordCount,
  publicationYear: books.publicationYear,
  genreIds: books.genreIds,
  author: authors.name,
  authorSlug: authors.slug,
  readers: readersSql,
  rating: ratingSql,
  ratingCount: ratingCountSql,
};

export type BookCard = {
  [K in keyof typeof cardColumns]: (typeof cardColumns)[K] extends { _: { type: infer T } } ? T : unknown;
};

function orderFor(sort: LibrarySearch["sort"] | CollectionRule["sort"] | "trending"): SQL[] {
  switch (sort) {
    case "newest":
      return [desc(books.publishedAt)];
    case "title":
      return [asc(books.title)];
    case "shortest":
      return [asc(books.wordCount)];
    case "longest":
      return [desc(books.wordCount)];
    case "rating":
      return [sql`${ratingSql} desc nulls last`, desc(ratingCountSql)];
    case "trending":
      return [desc(recentReadersSql), desc(readersSql), desc(books.publishedAt)];
    default:
      return [desc(readersSql), desc(books.publishedAt)];
  }
}

export async function genreIdBySlug(db: Db, slug: string) {
  const g = await db.query.genres.findFirst({ where: eq(genres.slug, slug) });
  return g ?? null;
}

/** Published books matching a search, a genre, a length or a collection rule. */
export async function findBooks(
  db: Db,
  opts: {
    q?: string;
    genreId?: number | null;
    length?: keyof typeof LENGTH_FILTERS;
    language?: string;
    minWords?: number;
    maxWords?: number;
    translated?: boolean;
    authorId?: string;
    sort: LibrarySearch["sort"] | CollectionRule["sort"] | "trending";
    page?: number;
    limit: number;
  },
) {
  const len = opts.length ? (LENGTH_FILTERS[opts.length] as { minMinutes?: number; maxMinutes?: number }) : null;
  const q = opts.q?.replace(/[%_\\]/g, (c) => `\\${c}`);
  const where = and(
    eq(books.status, "published"),
    q
      ? or(
          ilike(books.title, `%${q}%`),
          ilike(authors.name, `%${q}%`),
          ilike(books.translatorName, `%${q}%`),
          sql`array_to_string(${books.subjects}, ' ') ilike ${`%${q}%`}`,
        )
      : undefined,
    opts.genreId ? sql`${books.genreIds} @> array[${opts.genreId}]::integer[]` : undefined,
    len?.minMinutes !== undefined ? gte(books.readingMinutes, len.minMinutes) : undefined,
    len?.maxMinutes !== undefined ? lte(books.readingMinutes, len.maxMinutes) : undefined,
    opts.language ? eq(books.language, opts.language) : undefined,
    opts.minWords !== undefined ? gte(books.wordCount, opts.minWords) : undefined,
    opts.maxWords !== undefined ? lte(books.wordCount, opts.maxWords) : undefined,
    opts.translated ? isNotNull(books.translatorName) : undefined,
    opts.authorId ? eq(books.authorId, opts.authorId) : undefined,
  );
  const page = opts.page ?? 1;
  const [rows, total] = await Promise.all([
    db
      .select(cardColumns)
      .from(books)
      .innerJoin(authors, eq(authors.id, books.authorId))
      .where(where)
      .orderBy(...orderFor(opts.sort), asc(books.id))
      .limit(opts.limit)
      .offset((page - 1) * opts.limit),
    db
      .select({ n: sql<number>`count(*)`.mapWith(Number) })
      .from(books)
      .innerJoin(authors, eq(authors.id, books.authorId))
      .where(where),
  ]);
  return { books: rows, total: total[0]?.n ?? 0, page, pageSize: opts.limit };
}

export async function booksForRule(db: Db, rule: CollectionRule, limit: number, page = 1) {
  const genre = rule.genreSlug ? await genreIdBySlug(db, rule.genreSlug) : null;
  if (rule.genreSlug && !genre) return { books: [], total: 0, page, pageSize: limit };
  return findBooks(db, {
    genreId: genre?.id,
    minWords: rule.minWords,
    maxWords: rule.maxWords,
    translated: rule.translated,
    sort: rule.sort,
    page,
    limit,
  });
}
