import { expect, test } from "@playwright/test";
import { openRoom, openTool, signIn, uniqueEmail } from "./helpers";

const MOCK = "http://localhost:3999";

function ymd(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

test.describe("Journey 5 — Apple user connects a (fixture) Google Calendar", () => {
  test.use({ timezoneId: "America/Los_Angeles" });

  test("external and app events show together; disconnect removes only external ones", async ({ page, context, request }) => {
    await request.post(`${MOCK}/__control`, { data: { deny: false, down: false } });
    const me = await signIn(context, uniqueEmail("apple-user"), "apple");
    const sessionBefore = await (await context.request.get("/api/auth/get-session")).json();
    expect(sessionBefore.user.id).toBe(me.userId);

    await openRoom(page);
    const now = new Date();
    const day12 = ymd(new Date(now.getFullYear(), now.getMonth(), 12));
    const day14 = ymd(new Date(now.getFullYear(), now.getMonth(), 14));
    // An app-created event on the same day as Google's all-day event.
    await context.request.post("/api/events", { data: { title: "Pottery class", allDay: true, startDate: day12 } });

    await openTool(page, "calendar");
    const cal = page.locator('section[data-panel="calendar"]');
    await cal.getByRole("link", { name: "Connect Google Calendar" }).click();
    await expect(page).toHaveURL(/calendar=connected/);
    await expect(page.locator('section[data-panel="calendar"]')).toBeVisible();
    await expect(cal.getByText("Google Calendar connected.")).toBeVisible();
    await expect(cal.getByText("fixture.person@gmail.com")).toBeVisible();

    // The narrowest read-only scope was requested.
    const mock = await (await request.get(`${MOCK}/__state`)).json();
    expect(mock.lastScope).toBe("https://www.googleapis.com/auth/calendar.events.owned.readonly");

    await cal.locator(`[data-day="${day12}"]`).click();
    const google = cal.locator('.agenda-item[data-source="google"]', { hasText: "Fixture Holiday" });
    await expect(google).toBeVisible();
    await expect(google.locator(".source")).toHaveText("Google");
    await expect(google).toContainText("All day");
    await expect(cal.locator('.agenda-item[data-source="event"]', { hasText: "Pottery class" })).toBeVisible();
    await expect(cal.getByText("Should not show")).toHaveCount(0);
    // All-day Google event stays on the 12th in a timezone west of UTC.
    await cal.locator(`[data-day="${ymd(new Date(now.getFullYear(), now.getMonth(), 11))}"]`).click();
    await expect(cal.locator(".agenda-item", { hasText: "Fixture Holiday" })).toHaveCount(0);
    // Timed event 15:00 UTC shows at 7:00 AM Pacific (or 8:00 during DST).
    await cal.locator(`[data-day="${day14}"]`).click();
    await expect(cal.locator('.agenda-item[data-source="google"]', { hasText: "Fixture Standup" })).toContainText(/[78]:00/);
    // Recurring instances are expanded.
    const ext = await (await context.request.get(`/api/calendar/google/events?from=${ymd(new Date(now.getFullYear(), now.getMonth(), 1))}&to=${ymd(new Date(now.getFullYear(), now.getMonth() + 1, 0))}`)).json();
    expect(ext.events.filter((e: { title: string }) => e.title === "Fixture Weekly Walk").length).toBeGreaterThanOrEqual(3);

    // Identity unchanged: still the same Apple-authenticated user.
    const sessionAfter = await (await context.request.get("/api/auth/get-session")).json();
    expect(sessionAfter.user.id).toBe(me.userId);
    expect(sessionAfter.user.email).toBe(me.email);

    await cal.getByRole("button", { name: "Disconnect" }).click();
    await expect(cal.getByRole("link", { name: "Connect Google Calendar" })).toBeVisible();
    await cal.locator(`[data-day="${day12}"]`).click();
    await expect(cal.locator('.agenda-item[data-source="google"]')).toHaveCount(0);
    await expect(cal.locator('.agenda-item[data-source="event"]', { hasText: "Pottery class" })).toBeVisible();
    const revoked = await (await request.get(`${MOCK}/__state`)).json();
    expect(revoked.revoked).toContain("fixture-refresh");
    expect((await context.request.get("/api/calendar/google/status").then((r) => r.json())).connected).toBe(false);
  });

  test("declining access or Google being down leaves the calendar usable", async ({ page, context, request }) => {
    await signIn(context, uniqueEmail("decliner"), "apple");
    await request.post(`${MOCK}/__control`, { data: { deny: true } });
    await openRoom(page);
    await openTool(page, "calendar");
    const cal = page.locator('section[data-panel="calendar"]');
    await cal.getByRole("link", { name: "Connect Google Calendar" }).click();
    await expect(page).toHaveURL(/calendar=declined/);
    await expect(cal.getByText("wasn't connected")).toBeVisible();
    await cal.getByRole("button", { name: "Event" }).click();
    await cal.getByLabel("Title").fill("Still works");
    await cal.getByLabel("All day").check();
    await cal.getByRole("button", { name: "Add event" }).click();
    await expect(cal.locator(".agenda-item", { hasText: "Still works" })).toBeVisible();

    // Now connect, then simulate a Google outage.
    await request.post(`${MOCK}/__control`, { data: { deny: false, down: true } });
    await cal.getByRole("link", { name: "Connect Google Calendar" }).click();
    await expect(page).toHaveURL(/calendar=connected/);
    await expect(cal.getByText(/unavailable/)).toBeVisible();
    await expect(cal.locator(".agenda-item", { hasText: "Still works" })).toBeVisible();
    await request.post(`${MOCK}/__control`, { data: { down: false } });
  });
});
