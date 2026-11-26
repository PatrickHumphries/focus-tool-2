import { expect, type APIRequestContext, type BrowserContext, type Page } from "@playwright/test";
import { TEST_AUTH_SECRET } from "../../playwright.config";

let counter = 0;
export function uniqueEmail(label: string) {
  return `${label}-${Date.now()}-${++counter}@example.test`;
}

/** Sign in an isolated fixture identity; cookies land in the browser context. */
export async function signIn(ctx: BrowserContext | { request: APIRequestContext }, email: string, provider: "google" | "apple" = "google") {
  const res = await ctx.request.post("/api/test-auth/sign-in", {
    headers: { "x-test-auth-secret": TEST_AUTH_SECRET },
    data: { email, provider, name: email.split("@")[0] },
  });
  expect(res.status()).toBe(200);
  return (await res.json()) as { userId: string; email: string };
}

export async function openRoom(page: Page) {
  await page.goto("/room");
  await expect(page.locator('.room-scene[data-ready="true"]')).toBeVisible();
}

/** Click the Pixi canvas over a hotspot, using the aligned HTML button's box. */
export async function clickHotspot(page: Page, spot: "desk" | "bed") {
  const box = await page.locator(`[data-hotspot="${spot}"]`).boundingBox();
  if (!box) throw new Error("hotspot not laid out");
  await page.mouse.click(box.x + box.width * 0.5, box.y + box.height * 0.45);
}

export async function chooseActivity(page: Page, spot: "desk" | "bed", label: string) {
  await clickHotspot(page, spot);
  await page.getByRole("menuitemradio", { name: label }).click();
}

export async function openTool(page: Page, tool: string) {
  const btn = page.locator(`[data-tool="${tool}"]`);
  if ((await btn.getAttribute("aria-pressed")) !== "true") await btn.click();
  await expect(page.locator(`section[data-panel="${tool}"]`)).toBeVisible();
}
