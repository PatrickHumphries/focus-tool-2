import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

type DB = ReturnType<typeof drizzle<typeof schema>>;

const globalForDb = globalThis as unknown as { __lamplitSql?: ReturnType<typeof postgres>; __lamplitDb?: DB };

function connect(): DB {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set. Copy .env.example to .env.local and fill it in.");
  const client = globalForDb.__lamplitSql ?? postgres(url, { max: 10, onnotice: () => {} });
  globalForDb.__lamplitSql = client;
  return drizzle(client, { schema });
}

/** Lazily-created shared database handle (safe across Next.js hot reloads). */
export function getDb(): DB {
  if (!globalForDb.__lamplitDb) globalForDb.__lamplitDb = connect();
  return globalForDb.__lamplitDb;
}

export { schema };
