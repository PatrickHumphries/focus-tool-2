import { expect, test } from "@playwright/test";
import { signIn, uniqueEmail } from "./helpers";

test.describe("Journey 1 — the sign-in gate and per-user data", () => {
  test("signed-out visitors can't open the workspace or fetch private data", async ({ page, request }) => {
    await page.goto("/room");
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole("button", { name: /Continue with Google/ })).toBeVisible();
    await expect(page.getByRole("button", { name: /Continue with Apple/ })).toBeVisible();

    for (const path of ["/api/room", "/api/tasks", "/api/notes", "/api/habits?from=2026-01-01&to=2026-01-31", "/api/events?from=2026-01-01&to=2026-01-31", "/api/timer", "/api/sessions", "/api/calendar/google/status"]) {
      const r = await request.get(path);
      expect(r.status(), path).toBe(401);
    }
    expect((await request.post("/api/notes", { data: { title: "x" } })).status()).toBe(401);
    expect((await request.post("/api/timer", { data: { action: "start" } })).status()).toBe(401);
    // the test identity endpoint is invisible without the secret
    expect((await request.post("/api/test-auth/sign-in", { data: { email: "a@b.c" } })).status()).toBe(404);
    expect((await request.post("/api/test-auth/sign-in", { data: { email: "a@b.c" }, headers: { "x-test-auth-secret": "wrong" } })).status()).toBe(404);
  });

  test("two users cannot read or modify each other's records", async ({ browser }) => {
    const a = await browser.newContext();
    const b = await browser.newContext();
    await signIn(a, uniqueEmail("alice"));
    await signIn(b, uniqueEmail("bob"));

    const task = await (await a.request.post("/api/tasks", { data: { title: "Alice only", dueDate: "2026-11-20" } })).json();
    const note = await (await a.request.post("/api/notes", { data: { title: "Alice diary", body: "secret" } })).json();
    const event = await (await a.request.post("/api/events", { data: { title: "Alice event", allDay: true, startDate: "2026-11-21" } })).json();
    const habit = await (await a.request.post("/api/habits", { data: { name: "Alice habit" } })).json();

    const bTasks = await (await b.request.get("/api/tasks")).json();
    expect(bTasks.find((t: { id: string }) => t.id === task.id)).toBeUndefined();
    expect(await (await b.request.get("/api/notes")).json()).toEqual([]);
    expect(await (await b.request.get("/api/events?from=2026-11-01&to=2026-11-30")).json()).toEqual([]);

    expect((await b.request.patch(`/api/tasks/${task.id}`, { data: { title: "pwned" } })).status()).toBe(404);
    expect((await b.request.delete(`/api/tasks/${task.id}`)).status()).toBe(404);
    expect((await b.request.patch(`/api/notes/${note.id}`, { data: { body: "pwned" } })).status()).toBe(404);
    expect((await b.request.delete(`/api/events/${event.id}`)).status()).toBe(404);
    expect((await b.request.put(`/api/habits/${habit.id}/checkins`, { data: { day: "2026-11-18", done: true } })).status()).toBe(404);

    const still = await (await a.request.get("/api/notes")).json();
    expect(still[0]).toMatchObject({ id: note.id, body: "secret" });
    await a.close();
    await b.close();
  });
});
