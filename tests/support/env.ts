import { config } from "dotenv";

config({ path: ".env.local", quiet: true });

const base = process.env.DATABASE_URL ?? "postgres://lamplit:lamplit@localhost:54329/lamplit";
/** Tests never touch the dev database. */
export const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL ?? base.replace(/\/[^/?]+(\?|$)/, "/lamplit_test$1");
export const E2E_DATABASE_URL = process.env.E2E_DATABASE_URL ?? base.replace(/\/[^/?]+(\?|$)/, "/lamplit_e2e$1");
