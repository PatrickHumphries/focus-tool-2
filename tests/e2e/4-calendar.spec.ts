import { expect, test } from "@playwright/test";
import { openRoom, openTool, signIn, uniqueEmail } from "./helpers";

function ymd(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

test.describe("Journey 4 — tasks and calendar share one record", () => {
  test("a dated task shows on the calendar and moves when its date changes", async ({ page, context }) => {
    await signIn(context, uniqueEmail("cal"));
    await openRoom(page);
    const now = new Date();
    const d1 = ymd(new Date(now.getFullYear(), now.getMonth(), 9));
    const d2 = ymd(new Date(now.getFullYear(), now.getMonth(), 21));

    await openTool(page, "tasks");
    await page.getByLabel("New task").fill("Return library books");
    await page.getByLabel("Due date (optional)").fill(d1);
    await page.getByRole("button", { name: "Add", exact: true }).click();

    await openTool(page, "calendar");
    const cal = page.locator('section[data-panel="calendar"]');
    await cal.locator(`[data-day="${d1}"]`).click();
    const item = cal.locator('.agenda-item[data-source="task"]', { hasText: "Return library books" });
    await expect(item).toBeVisible();
    await expect(item.locator(".source")).toHaveText("Task");

    // Edit the date from the calendar.
    await item.getByRole("button", { name: /Edit/ }).click();
    await cal.getByLabel("Due date").fill(d2);
    await cal.getByRole("button", { name: "Save" }).click();
    await expect(cal.locator(".agenda-item", { hasText: "Return library books" })).toHaveCount(0);
    await cal.locator(`[data-day="${d2}"]`).click();
    await expect(cal.locator(".agenda-item", { hasText: "Return library books" })).toBeVisible();

    // The Tasks view reads the same record.
    await openTool(page, "tasks");
    await page.getByRole("tab", { name: "Upcoming" }).click();
    const today = ymd(now);
    const tasks = page.locator('section[data-panel="tasks"]');
    if (d2 > today) await expect(tasks.locator(".task", { hasText: "Return library books" })).toBeVisible();
    // Complete it from the calendar; it leaves the open lists.
    await openTool(page, "calendar");
    await cal.locator(".agenda-item", { hasText: "Return library books" }).getByRole("checkbox").check();
    await openTool(page, "tasks");
    await page.getByRole("tab", { name: "Completed" }).click();
    await expect(tasks.locator(".task", { hasText: "Return library books" })).toBeVisible();
  });
});

test.describe("Journey 4b — all-day entries west of UTC", () => {
  test.use({ timezoneId: "America/Los_Angeles" });
  test("an all-day event stays on its date", async ({ page, context }) => {
    await signIn(context, uniqueEmail("allday"));
    await openRoom(page);
    const now = new Date();
    const day = ymd(new Date(now.getFullYear(), now.getMonth(), 16));
    const prev = ymd(new Date(now.getFullYear(), now.getMonth(), 15));
    const next = ymd(new Date(now.getFullYear(), now.getMonth(), 17));
    await openTool(page, "calendar");
    const cal = page.locator('section[data-panel="calendar"]');
    await cal.locator(`[data-day="${day}"]`).click();
    await cal.getByRole("button", { name: "Event" }).click();
    await cal.getByLabel("Title").fill("Farmers market");
    await cal.getByLabel("All day").check();
    await cal.getByRole("button", { name: "Add event" }).click();
    await expect(cal.locator(".agenda-item", { hasText: "Farmers market" })).toContainText("All day");

    await page.reload();
    await openTool(page, "calendar");
    await cal.locator(`[data-day="${day}"]`).click();
    await expect(cal.locator(".agenda-item", { hasText: "Farmers market" })).toBeVisible();
    for (const other of [prev, next]) {
      await cal.locator(`[data-day="${other}"]`).click();
      await expect(cal.locator(".agenda-item", { hasText: "Farmers market" })).toHaveCount(0);
    }
    // Stored as a plain date, not an instant.
    const events = await (await context.request.get(`/api/events?from=${prev}&to=${next}`)).json();
    expect(events[0]).toMatchObject({ allDay: true, startDate: day, endDate: day, startAt: null });
  });
});
