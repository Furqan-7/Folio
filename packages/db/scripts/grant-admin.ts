import { createDb, eq, users } from "../src";

const email = process.argv[2]?.trim().toLowerCase();
if (!email) {
  console.error("Usage: pnpm admin:grant you@example.com");
  process.exit(1);
}
const { db, client } = createDb(process.env.DATABASE_URL, { max: 1 });
const rows = await db.update(users).set({ role: "admin" }).where(eq(users.email, email)).returning({ id: users.id });
await client.end();
if (!rows.length) {
  console.error(`No account with the email ${email}. Sign up first, then run this again.`);
  process.exit(1);
}
console.log(`${email} is now an admin.`);
