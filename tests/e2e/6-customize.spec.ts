import { expect, test } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { chooseActivity, openRoom, openTool, signIn, uniqueEmail } from "./helpers";

const SHOTS = "screenshots";

test("Journey 6 — customize the character and bedding, then see them in every pose", async ({ page, context, browser }) => {
  mkdirSync(SHOTS, { recursive: true });
  const email = uniqueEmail("dresser");
  await signIn(context, email);
  await openRoom(page);
  await openTool(page, "customize");
  const panel = page.locator('section[data-panel="customize"]');

  await panel.getByRole("radio", { name: "Deep" }).check();
  await panel.getByRole("radio", { name: "Curls" }).check();
  await panel.getByRole("radio", { name: "Black" }).first().check();
  await panel.getByRole("radio", { name: "Full beard" }).check();
  await panel.getByRole("radio", { name: "Round" }).check();
  await expect(panel.getByRole("switch", { name: "Cap" })).toBeChecked();
  await panel.getByRole("radio", { name: "Tomato" }).check();
  await expect(panel.getByRole("switch", { name: "Headphones" })).toBeChecked();
  await panel.getByRole("radio", { name: "Mustard" }).check();
  await panel.getByRole("tab", { name: "Room" }).click();
  await panel.getByRole("radio", { name: "Ember patchwork" }).check();

  // Saved on the server
  await expect
    .poll(async () => (await (await context.request.get("/api/room")).json()).room.bedding)
    .toBe("ember-patch");
  const saved = await (await context.request.get("/api/room")).json();
  expect(saved.appearance).toMatchObject({ skin: "deep", hairStyle: "curly", hairColor: "black", cap: true, capColor: "tomato", headphones: true, glasses: "round", facialHair: "beard" });

  await page.locator('[data-tool="customize"]').click(); // close panel
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${SHOTS}/06-custom-typing.png` });
  await chooseActivity(page, "desk", "Read");
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${SHOTS}/06-custom-reading.png` });
  await chooseActivity(page, "bed", "Sleep");
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${SHOTS}/06-custom-sleeping.png` });
  await chooseActivity(page, "bed", "Relax");
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${SHOTS}/06-custom-relaxing.png` });

  // A different browser, same account: the room comes back.
  const other = await browser.newContext();
  await signIn(other, email);
  const p2 = await other.newPage();
  await openRoom(p2);
  await expect(p2.locator(".room-scene")).toHaveAttribute("data-activity", "relax");
  const again = await (await other.request.get("/api/room")).json();
  expect(again.room.bedding).toBe("ember-patch");
  expect(again.appearance.hairStyle).toBe("curly");
  await other.close();
});

test("Lights and window views change the room", async ({ page, context }) => {
  await signIn(context, uniqueEmail("lights"));
  await openRoom(page);
  await page.screenshot({ path: `${SHOTS}/01-bedroom-sunset.png` });
  await openTool(page, "customize");
  const panel = page.locator('section[data-panel="customize"]');
  await panel.getByRole("tab", { name: "Room" }).click();
  await panel.getByRole("switch", { name: "Desk lamp" }).uncheck();
  await panel.getByRole("radio", { name: "Night", exact: true }).check();
  await panel.getByRole("radio", { name: "Sage stripe" }).check();
  await panel.getByRole("radio", { name: "Dark walnut" }).check();
  await panel.getByRole("radio", { name: "Harbor nights" }).check();
  await page.locator('[data-tool="customize"]').click();
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${SHOTS}/07-night-lamp-off.png` });
  const r = await (await context.request.get("/api/room")).json();
  expect(r.room).toMatchObject({ lamp: false, window: "night", bedding: "sage-stripe", desk: "walnut", prints: "harbor" });
});
