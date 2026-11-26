import { expect, test } from "@playwright/test";
import { openRoom, signIn, uniqueEmail } from "./helpers";

test("Journey 3 — completing a session with two tabs open records it exactly once", async ({ context }) => {
  test.setTimeout(150_000);
  await signIn(context, uniqueEmail("twotabs"));
  // Shortest allowed focus length so the test completes in about a minute.
  expect((await context.request.put("/api/timer/settings", { data: { focusMinutes: 1 } })).status()).toBe(200);

  const tab1 = await context.newPage();
  const tab2 = await context.newPage();
  await openRoom(tab1);
  await openRoom(tab2);
  await tab1.locator('[data-tool="focus"]').click();
  await tab1.getByRole("button", { name: "Start focus" }).click();
  // The second tab picks up the running session via cross-tab sync.
  await expect(tab2.locator('.timer-pill[data-phase="focus"]')).toBeVisible({ timeout: 10_000 });

  // Both tabs reach zero and ask the server to complete the run.
  await expect(tab1.locator('.timer-pill[data-phase="short_break"]')).toBeVisible({ timeout: 90_000 });
  await expect(tab2.locator('.timer-pill[data-phase="short_break"]')).toBeVisible({ timeout: 30_000 });

  // A third client reloading at the same moment must not add another entry.
  const third = await context.newPage();
  await openRoom(third);

  const history = await (await context.request.get("/api/sessions")).json();
  expect(history.totalSessions).toBe(1);
  expect(history.totalSeconds).toBe(60);

  await third.locator('[data-tool="more"], .more > .tool').first().click();
  await third.getByRole("menuitem", { name: "Session history" }).click();
  await expect(third.getByTestId("history-total-sessions")).toHaveText("1");
});
