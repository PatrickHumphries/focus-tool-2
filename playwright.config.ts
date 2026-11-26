import { defineConfig, devices } from "@playwright/test";
import { E2E_DATABASE_URL } from "./tests/support/env";

const PORT = 3200;
const MOCK = 3999;
export const TEST_AUTH_SECRET = "e2e-test-auth-secret-0123456789";

/**
 * End-to-end journeys against a production build (`npm run build` first).
 * Google is replaced by tests/fixtures/google-mock.ts; identities come from the
 * guarded test sign-in endpoint. Nothing here talks to real Google or Apple.
 */
export default defineConfig({
  testDir: "tests/e2e",
  timeout: 120_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [["list"]],
  globalSetup: "./tests/support/playwright-global.ts",
  use: {
    baseURL: `http://localhost:${PORT}`,
    ...devices["Desktop Chrome"],
    viewport: { width: 1440, height: 900 },
    trace: "retain-on-failure",
  },
  webServer: [
    {
      command: "npx tsx tests/fixtures/google-mock.ts",
      port: MOCK,
      reuseExistingServer: false,
      env: { GOOGLE_MOCK_PORT: String(MOCK) },
    },
    {
      command: `npx next start -p ${PORT}`,
      port: PORT,
      reuseExistingServer: false,
      timeout: 120_000,
      env: {
        DATABASE_URL: E2E_DATABASE_URL,
        BETTER_AUTH_URL: `http://localhost:${PORT}`,
        TEST_AUTH_SECRET,
        GOOGLE_CLIENT_ID: "fixture-client-id",
        GOOGLE_CLIENT_SECRET: "fixture-client-secret",
        GOOGLE_OAUTH_AUTHORIZE_URL: `http://localhost:${MOCK}/o/oauth2/v2/auth`,
        GOOGLE_OAUTH_TOKEN_URL: `http://localhost:${MOCK}/token`,
        GOOGLE_OAUTH_REVOKE_URL: `http://localhost:${MOCK}/revoke`,
        GOOGLE_CALENDAR_API_URL: `http://localhost:${MOCK}/calendar/v3`,
      },
    },
  ],
});
