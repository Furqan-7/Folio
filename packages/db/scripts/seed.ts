import { slugify } from "@folio/shared";
import { createDb, genres } from "../src";

/** Starting genres. Admins assign them to books; the import keeps the source's subjects too. */
const GENRES = [
  "Fiction",
  "Classics",
  "Adventure",
  "Romance",
  "Mystery",
  "Science fiction",
  "Fantasy",
  "Horror",
  "Poetry",
  "Drama",
  "Short stories",
  "Children's",
  "Philosophy",
  "History",
  "Biography",
  "Essays",
  "Religion",
  "Science",
  "Politics",
  "Economics",
  "Psychology",
  "Travel",
  "Satire",
  "Mythology",
];

const { db, client } = createDb(process.env.DATABASE_URL, { max: 1 });
await db
  .insert(genres)
  .values(GENRES.map((name) => ({ name, slug: slugify(name) })))
  .onConflictDoNothing();
await client.end();
console.log(`Seeded ${GENRES.length} genres.`);
