/**
 * Dev helper: sign in a fixture user and capture screenshots of the workspace.
 *   npx tsx scripts/dev/shoot.ts <baseUrl> <outDir> [width height] [actions...]
 * Requires the server to run with TEST_AUTH_SECRET=local-dev-test-secret-123456.
 */
import { chromium } from "@playwright/test";
import { mkdirSync } from "node:fs";

const [base = "http://localhost:3100", out = "screenshots", w = "1440", h = "900", ...steps] = process.argv.slice(2);
mkdirSync(out, { recursive: true });

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: Number(w), height: Number(h) }, deviceScaleFactor: 1 });
const page = await ctx.newPage();
page.on("console", (m) => {
  if (m.type() === "error") console.log("console:", m.text());
});
page.on("pageerror", (e) => console.log("pageerror:", e.message));

await page.goto(base + "/");
await page.waitForSelector('.room-scene[data-ready="true"]', { timeout: 60_000 });
await page.waitForTimeout(500);
await page.screenshot({ path: `${out}/signin.png` });

const r = await ctx.request.post(base + "/api/test-auth/sign-in", {
  headers: { "x-test-auth-secret": "local-dev-test-secret-123456" },
  data: { email: "shots@example.test", name: "Shots" },
});
console.log("sign-in", r.status());
await page.goto(base + "/room");
await page.waitForSelector('.room-scene[data-ready="true"]', { timeout: 60_000 });
await page.waitForTimeout(800);
await page.screenshot({ path: `${out}/room.png` });

for (const step of steps) {
  const [kind, arg] = step.split(":");
  if (kind === "panel") await page.click(`[data-tool="${arg}"]`);
  if (kind === "click") await page.click(arg);
  if (kind === "wait") await page.waitForTimeout(Number(arg));
  if (kind === "shot") await page.screenshot({ path: `${out}/${arg}.png` });
}
await browser.close();
