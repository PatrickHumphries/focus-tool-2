import { ensureDatabase } from "../../scripts/ensure-db";
import { TEST_DATABASE_URL } from "./env";

export default async function setup() {
  await ensureDatabase(TEST_DATABASE_URL);
}
