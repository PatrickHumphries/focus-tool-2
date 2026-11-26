import { expect, test, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { chooseActivity, openRoom, openTool, signIn, uniqueEmail } from "./helpers";

const SHOTS = "screenshots";

async function pointerRoute(page: Page, tag: string) {
  await chooseActivity(page, "desk", "Write");
  await expect(page.locator(".room-scene")).toHaveAttribute("data-activity", "write");
  await openTool(page, "focus");
  await page.getByRole("button", { name: "Start focus" }).click();
  await expect(page.locator('.timer-pill[data-status="running"]')).toBeVisible();
  await openTool(page, "notebook");
  await page.getByRole("button", { name: "New" }).click();
  await page.getByLabel("Note text").fill(`Written with a pointer on ${tag}`);
  await expect(page.locator('.save-state[data-state="saved"]')).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/${tag}-pointer-notebook.png` });
  await page.getByRole("button", { name: "Close Notebook" }).click();
}

async function keyboardRoute(page: Page, tag: string) {
  // Bed hotspot is a real button: focus it, open the menu, pick Relax.
  await page.locator('[data-hotspot="bed"]').focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("menu", { name: "Bed activities" })).toBeVisible();
  await page.keyboard.press("ArrowDown");
  await expect(page.getByRole("menuitemradio", { name: "Relax" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator(".room-scene")).toHaveAttribute("data-activity", "relax");
  await expect(page.locator('[data-hotspot="bed"]')).toBeFocused();

  // Desk via keyboard: Type
  await page.locator('[data-hotspot="desk"]').focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("menuitemradio", { name: "Type" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator(".room-scene")).toHaveAttribute("data-activity", "type");

  // Timer: end the running session and start a new one, all from the keyboard.
  await page.locator('[data-tool="focus"]').focus();
  await page.keyboard.press("Enter");
  await expect(page.locator('section[data-panel="focus"] h2')).toBeFocused();
  const end = page.getByRole("button", { name: "End session" });
  await end.focus();
  await page.keyboard.press("Enter");
  const start = page.getByRole("button", { name: "Start focus" });
  await start.focus();
  await page.keyboard.press("Enter");
  await expect(page.locator('.timer-pill[data-status="running"]')).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator('section[data-panel="focus"]')).toBeHidden();

  // Notebook from the keyboard
  await page.locator('[data-tool="notebook"]').focus();
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: "New" }).focus();
  await page.keyboard.press("Enter");
  await page.getByLabel("Note text").focus();
  await page.keyboard.type(`Typed with the keyboard on ${tag}`);
  await expect(page.locator('.save-state[data-state="saved"]')).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/${tag}-keyboard-notebook.png` });
}

test.describe("Journey 7 — laptop viewport", () => {
  test.use({ viewport: { width: 1366, height: 768 } });
  test("pointer and keyboard routes", async ({ page, context }) => {
    mkdirSync(SHOTS, { recursive: true });
    await signIn(context, uniqueEmail("laptop"));
    await openRoom(page);
    await page.screenshot({ path: `${SHOTS}/laptop-room.png` });
    await pointerRoute(page, "laptop");
    await keyboardRoute(page, "laptop");
    // Room-only view shows just the time, with a clear way back.
    await page.keyboard.press("Escape");
    await page.locator(".more > .tool").click();
    await page.getByRole("menuitem", { name: "Room view" }).click();
    await expect(page.locator("#toolbar")).toBeHidden();
    await expect(page.locator('.timer-pill[data-status="running"]')).toBeVisible();
    await page.screenshot({ path: `${SHOTS}/laptop-room-view.png` });
    await page.getByRole("button", { name: "Back to workspace" }).click();
    await expect(page.locator("#toolbar")).toBeVisible();
  });
});

test.describe("Journey 7 — narrow mobile viewport", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  test("pointer and keyboard routes", async ({ page, context }) => {
    mkdirSync(SHOTS, { recursive: true });
    await signIn(context, uniqueEmail("phone"));
    await openRoom(page);
    await page.screenshot({ path: `${SHOTS}/mobile-room.png` });
    await pointerRoute(page, "mobile");
    await keyboardRoute(page, "mobile");
    // Toolbar buttons are reachable and readable
    const box = await page.locator('[data-tool="tasks"]').boundingBox();
    expect(box!.height).toBeGreaterThanOrEqual(44);
    await openTool(page, "calendar");
    await page.screenshot({ path: `${SHOTS}/mobile-calendar.png` });
  });
});
