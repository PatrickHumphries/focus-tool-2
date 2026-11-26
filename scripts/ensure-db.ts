/**
 * Creates the database named in DATABASE_URL if it doesn't exist, then applies migrations.
 * Used by the test setups (vitest/playwright) so a clean checkout can run tests.
 */
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";

export async function ensureDatabase(url: string) {
  const u = new URL(url);
  const name = u.pathname.slice(1);
  const admin = new URL(url);
  admin.pathname = "/postgres";
  const a = postgres(admin.toString(), { max: 1, onnotice: () => {} });
  try {
    const rows = await a`select 1 from pg_database where datname = ${name}`;
    if (!rows.length) await a.unsafe(`create database "${name.replace(/"/g, "")}"`);
  } finally {
    await a.end();
  }
  const c = postgres(url, { max: 1, onnotice: () => {} });
  try {
    await migrate(drizzle(c), { migrationsFolder: "drizzle" });
  } finally {
    await c.end();
  }
}

if (process.argv[1]?.endsWith("ensure-db.ts")) {
  const url = process.argv[2] ?? process.env.DATABASE_URL;
  if (!url) throw new Error("Pass a DATABASE_URL");
  await ensureDatabase(url);
  console.log("ready:", url.replace(/:[^:@/]+@/, ":***@"));
}
