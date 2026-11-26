import postgres from "postgres";
import { ensureDatabase } from "../../scripts/ensure-db";
import { E2E_DATABASE_URL } from "./env";

export default async function setup() {
  await ensureDatabase(E2E_DATABASE_URL);
  const sql = postgres(E2E_DATABASE_URL, { max: 1, onnotice: () => {} });
  await sql`truncate table "user" cascade`;
  await sql.end();
}
