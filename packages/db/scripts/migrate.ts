import { createDb, runMigrations } from "../src";

const { db, client } = createDb(process.env.DATABASE_URL, { max: 1 });
await runMigrations(db);
await client.end();
console.log("Migrations applied.");
