import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import * as ws from "@/server/services/workspace";
import { getTimer, timerAction, updateTimerSettings } from "@/server/services/timer";
import { NotFoundError } from "@/server/services/workspace";

const db = getDb();

async function makeUser(label: string) {
  const id = randomUUID();
  await db.insert(schema.user).values({ id, name: label, email: `${label}-${id}@example.test` });
  return id;
}

beforeEach(async () => {
  await db.execute(sql`truncate table "user" cascade`);
});
afterAll(async () => {
  await db.execute(sql`truncate table "user" cascade`);
});

describe("ownership is enforced in the data layer", () => {
  it("two users cannot read or modify each other's records", async () => {
    const alice = await makeUser("alice");
    const bob = await makeUser("bob");

    const task = await ws.createTask(db, alice, { title: "Alice's task", dueDate: "2026-11-20" });
    const note = await ws.createNote(db, alice, { title: "Diary", body: "private" });
    const habit = await ws.createHabit(db, alice, { name: "Stretch" });
    const event = await ws.createEvent(db, alice, { title: "Dentist", allDay: true, startDate: "2026-11-21" });
    await ws.saveRoom(db, alice, { activity: "read" });

    // Bob sees nothing of Alice's
    expect(await ws.listTasks(db, bob, {})).toEqual([]);
    expect(await ws.listNotes(db, bob)).toEqual([]);
    expect(await ws.listHabits(db, bob, "2026-11-01", "2026-11-30")).toEqual([]);
    expect(await ws.listEvents(db, bob, "2026-11-01", "2026-11-30")).toEqual([]);
    expect((await ws.getRoom(db, bob)).activity).toBe("type");

    // ...and can't change or delete it, even knowing the ids
    await expect(ws.updateTask(db, bob, task.id, { title: "pwned" })).rejects.toBeInstanceOf(NotFoundError);
    await expect(ws.deleteTask(db, bob, task.id)).rejects.toBeInstanceOf(NotFoundError);
    await expect(ws.updateNote(db, bob, note.id, { body: "pwned" })).rejects.toBeInstanceOf(NotFoundError);
    await expect(ws.deleteNote(db, bob, note.id)).rejects.toBeInstanceOf(NotFoundError);
    await expect(ws.setCheckin(db, bob, habit.id, "2026-11-18", true)).rejects.toBeInstanceOf(NotFoundError);
    await expect(ws.deleteHabit(db, bob, habit.id)).rejects.toBeInstanceOf(NotFoundError);
    await expect(ws.updateEvent(db, bob, event.id, { title: "pwned" })).rejects.toBeInstanceOf(NotFoundError);
    await expect(ws.deleteEvent(db, bob, event.id)).rejects.toBeInstanceOf(NotFoundError);

    // Alice's data is intact
    expect((await ws.listTasks(db, alice, {}))[0].title).toBe("Alice's task");
    expect((await ws.listNotes(db, alice))[0].body).toBe("private");
    expect((await ws.getRoom(db, alice)).activity).toBe("read");
  });
});

describe("focus sessions are recorded exactly once", () => {
  it("concurrent completions from several tabs produce one history entry", async () => {
    const u = await makeUser("timer");
    await updateTimerSettings(db, u, { focusMinutes: 1 });
    const t0 = new Date();
    await timerAction(db, u, { type: "start" }, t0);
    const later = new Date(t0.getTime() + 61_000);
    // Two tabs ask to complete, a third reloads (GET), all at once.
    await Promise.all([
      timerAction(db, u, { type: "complete" }, later),
      timerAction(db, u, { type: "complete" }, later),
      getTimer(db, u, later),
      getTimer(db, u, later),
    ]);
    const rows = await db.select().from(schema.focusSessions).where(eq(schema.focusSessions.userId, u));
    expect(rows).toHaveLength(1);
    expect(rows[0].durationSeconds).toBe(60);
    const h = await ws.sessionHistory(db, u);
    expect(h.totalSessions).toBe(1);
    expect(h.totalSeconds).toBe(60);
    // the break started automatically
    const now = await getTimer(db, u, later);
    expect(now.timer.phase).toBe("short_break");
  });

  it("reloading after the session ended still records it", async () => {
    const u = await makeUser("reload");
    await updateTimerSettings(db, u, { focusMinutes: 1 });
    const t0 = new Date();
    await timerAction(db, u, { type: "start" }, t0);
    const res = await getTimer(db, u, new Date(t0.getTime() + 10 * 60_000));
    expect(res.recorded).toBe(1);
    expect(res.timer.status).toBe("idle");
  });
});

describe("tasks and the calendar share one record", () => {
  it("a dated task moves when its date changes", async () => {
    const u = await makeUser("cal");
    const t = await ws.createTask(db, u, { title: "Send draft", dueDate: "2026-11-20" });
    const nov = await ws.listTasks(db, u, { view: "range", from: "2026-11-01", to: "2026-11-30" });
    expect(nov.map((x) => x.id)).toContain(t.id);
    await ws.updateTask(db, u, t.id, { dueDate: "2026-12-03" });
    expect((await ws.listTasks(db, u, { view: "range", from: "2026-11-01", to: "2026-11-30" })).map((x) => x.id)).not.toContain(t.id);
    const dec = await ws.listTasks(db, u, { view: "range", from: "2026-12-01", to: "2026-12-31" });
    expect(dec.find((x) => x.id === t.id)?.dueDate).toBe("2026-12-03");
    await ws.updateTask(db, u, t.id, { completed: true });
    expect((await ws.listTasks(db, u, { view: "completed" })).map((x) => x.id)).toContain(t.id);
    expect((await ws.listTasks(db, u, { view: "upcoming", today: "2026-11-18" })).map((x) => x.id)).not.toContain(t.id);
  });

  it("all-day events are stored as plain dates", async () => {
    const u = await makeUser("allday");
    const e = await ws.createEvent(db, u, { title: "Holiday", allDay: true, startDate: "2026-11-26", endDate: "2026-11-27" });
    expect(e).toMatchObject({ startDate: "2026-11-26", endDate: "2026-11-27", startAt: null });
    expect(await ws.listEvents(db, u, "2026-11-27", "2026-11-27")).toHaveLength(1);
    expect(await ws.listEvents(db, u, "2026-11-28", "2026-11-30")).toHaveLength(0);
  });

  it("habit check-ins can be corrected", async () => {
    const u = await makeUser("habit");
    const h = await ws.createHabit(db, u, { name: "Water" });
    await ws.setCheckin(db, u, h.id, "2026-11-17", true);
    await ws.setCheckin(db, u, h.id, "2026-11-17", true); // idempotent
    expect((await ws.listHabits(db, u, "2026-11-01", "2026-11-30"))[0].days).toEqual(["2026-11-17"]);
    await ws.setCheckin(db, u, h.id, "2026-11-17", false);
    await ws.setCheckin(db, u, h.id, "2026-11-18", true);
    expect((await ws.listHabits(db, u, "2026-11-01", "2026-11-30"))[0].days).toEqual(["2026-11-18"]);
  });
});
