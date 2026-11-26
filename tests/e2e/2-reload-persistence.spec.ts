import { expect, test } from "@playwright/test";
import { chooseActivity, openRoom, openTool, signIn, uniqueEmail } from "./helpers";

function seconds(clock: string) {
  const [m, s] = clock.trim().split(":").map(Number);
  return m * 60 + s;
}

test("Journey 2 — focus, switch to reading, write a note, reload: everything is where it was", async ({ page, context }) => {
  await signIn(context, uniqueEmail("reload"));
  await openRoom(page);
  // First minute: the character is already typing.
  await expect(page.locator(".room-scene")).toHaveAttribute("data-activity", "type");

  await openTool(page, "focus");
  await page.getByRole("button", { name: "Start focus" }).click();
  await expect(page.getByTestId("timer-pill-clock")).toBeVisible();

  await chooseActivity(page, "desk", "Read");
  await expect(page.locator(".room-scene")).toHaveAttribute("data-activity", "read");

  await openTool(page, "notebook");
  await page.getByRole("button", { name: "New" }).click();
  await page.getByLabel("Note title").fill("Reading notes");
  await page.getByLabel("Note text").fill("The lamp makes everything warmer.");
  await expect(page.locator('.save-state[data-state="saved"]')).toBeVisible();
  // Timer kept running while the notebook was open.
  await expect(page.locator('.timer-pill[data-status="running"]')).toBeVisible();

  const before = seconds(await page.getByTestId("timer-pill-clock").innerText());
  await page.waitForTimeout(2500);
  await page.reload();
  await expect(page.locator('.room-scene[data-ready="true"]')).toBeVisible();

  // Timer reconciles from saved timestamps: still running, and time has passed.
  await expect(page.locator('.timer-pill[data-status="running"]')).toBeVisible();
  const after = seconds(await page.getByTestId("timer-pill-clock").innerText());
  expect(after).toBeLessThan(before);
  expect(before - after).toBeLessThanOrEqual(8);
  expect(after).toBeGreaterThan(24 * 60 - 30);

  await expect(page.locator(".room-scene")).toHaveAttribute("data-activity", "read");
  await openTool(page, "notebook");
  await expect(page.getByLabel("Note title")).toHaveValue("Reading notes");
  await expect(page.getByLabel("Note text")).toHaveValue("The lamp makes everything warmer.");
});

test("A failed save is recoverable and the text is kept", async ({ page, context }) => {
  await signIn(context, uniqueEmail("savefail"));
  await openRoom(page);
  await openTool(page, "notebook");
  await page.getByRole("button", { name: "New" }).click();
  await expect(page.getByLabel("Note title")).toHaveValue("Untitled note");

  await page.route("**/api/notes/*", (route) => (route.request().method() === "PATCH" ? route.fulfill({ status: 500, body: '{"error":"boom"}' }) : route.continue()));
  await page.getByLabel("Note text").fill("Do not lose me");
  const banner = page.locator(".banner.error[role=alert]");
  await expect(banner).toContainText("Couldn’t save");
  // Switching panels keeps the draft.
  await openTool(page, "tasks");
  await openTool(page, "notebook");
  await expect(page.getByLabel("Note text")).toHaveValue("Do not lose me");

  await page.unroute("**/api/notes/*");
  await banner.getByRole("button", { name: "Retry" }).click();
  await expect(page.locator('.save-state[data-state="saved"]')).toBeVisible();
  const notes = await (await context.request.get("/api/notes")).json();
  expect(notes[0].body).toBe("Do not lose me");
});
