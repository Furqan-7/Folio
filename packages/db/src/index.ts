import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

export * from "./schema";
export { schema };
export { and, asc, cosineDistance, count, countDistinct, desc, eq, gt, gte, ilike, inArray, isNotNull, isNull, lt, lte, ne, notInArray, or, sql } from "drizzle-orm";
export type { SQL } from "drizzle-orm";

export type Db = ReturnType<typeof createDb>["db"];

/** One pool per process. `max` stays small: the API and worker are separate processes. */
export function createDb(url = process.env.DATABASE_URL, { max = 10 } = {}) {
  if (!url) throw new Error("DATABASE_URL is not set");
  const client = postgres(url, { max, onnotice: () => {} });
  const db = drizzle(client, { schema, casing: "snake_case" });
  return { db, client };
}
export { refreshBookRights } from "./rights";
export * from "./habit";
export * from "./submissions";

/** Applies the SQL migrations in packages/db/migrations. */
export async function runMigrations(db: Db) {
  const { migrate } = await import("drizzle-orm/postgres-js/migrator");
  const { fileURLToPath } = await import("node:url");
  await migrate(db, { migrationsFolder: fileURLToPath(new URL("../migrations", import.meta.url)) });
}
