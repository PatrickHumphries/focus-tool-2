/**
 * User-owned data access. Every function takes the authenticated `userId` and
 * scopes every read and write by it, so ownership is enforced in one place and
 * the HTTP layer can't forget to.
 */
import { and, asc, desc, eq, gte, ilike, isNotNull, isNull, lte, or, sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import * as schema from "@/db/schema";
import { DEFAULT_ROOM_STATE, sanitizeRoomState, type RoomState } from "@/lib/room";
import { addDays, isDay, type Day } from "@/lib/dates";

export type DB = PostgresJsDatabase<typeof schema>;

export class NotFoundError extends Error {
  constructor(what = "Not found") {
    super(what);
  }
}
export class ValidationError extends Error {}

const { roomState, tasks, notes, habits, habitCheckins, events, focusSessions } = schema;

/* ------------------------------------------------------------------ room */

export async function getRoom(db: DB, userId: string): Promise<RoomState> {
  const [row] = await db.select().from(roomState).where(eq(roomState.userId, userId));
  if (!row) return DEFAULT_ROOM_STATE;
  return sanitizeRoomState(row);
}

export async function saveRoom(db: DB, userId: string, patch: Partial<RoomState>): Promise<RoomState> {
  const current = await getRoom(db, userId);
  const next = sanitizeRoomState({
    appearance: { ...current.appearance, ...(patch.appearance ?? {}) },
    room: { ...current.room, ...(patch.room ?? {}) },
    activity: patch.activity ?? current.activity,
  });
  await db
    .insert(roomState)
    .values({ userId, appearance: next.appearance, room: next.room, activity: next.activity })
    .onConflictDoUpdate({
      target: roomState.userId,
      set: { appearance: next.appearance, room: next.room, activity: next.activity, updatedAt: new Date() },
    });
  return next;
}

/* ------------------------------------------------------------------ tasks */

export type TaskDTO = {
  id: string;
  title: string;
  notes: string;
  dueDate: string | null;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

const taskDTO = (t: typeof tasks.$inferSelect): TaskDTO => ({
  id: t.id,
  title: t.title,
  notes: t.notes,
  dueDate: t.dueDate,
  completedAt: t.completedAt?.toISOString() ?? null,
  createdAt: t.createdAt.toISOString(),
  updatedAt: t.updatedAt.toISOString(),
});

function cleanTitle(v: unknown, field = "Title"): string {
  if (typeof v !== "string" || !v.trim()) throw new ValidationError(`${field} is required`);
  if (v.length > 500) throw new ValidationError(`${field} is too long`);
  return v.trim();
}

function cleanText(v: unknown, max = 20_000): string {
  if (v == null) return "";
  if (typeof v !== "string") throw new ValidationError("Expected text");
  if (v.length > max) throw new ValidationError("Text is too long");
  return v;
}

function cleanDay(v: unknown): Day | null {
  if (v == null || v === "") return null;
  if (!isDay(v)) throw new ValidationError("Dates must be YYYY-MM-DD");
  return v;
}

export async function listTasks(db: DB, userId: string, opts: { view?: string; today?: string; from?: string; to?: string }): Promise<TaskDTO[]> {
  const owner = eq(tasks.userId, userId);
  const today = isDay(opts.today) ? opts.today : new Date().toISOString().slice(0, 10);
  let where;
  let order = [asc(tasks.dueDate), asc(tasks.createdAt)];
  switch (opts.view) {
    case "today":
      where = and(owner, isNull(tasks.completedAt), or(isNull(tasks.dueDate), lte(tasks.dueDate, today)));
      break;
    case "upcoming":
      where = and(owner, isNull(tasks.completedAt), sql`${tasks.dueDate} > ${today}`);
      break;
    case "completed":
      where = and(owner, isNotNull(tasks.completedAt));
      order = [desc(tasks.completedAt)];
      break;
    case "range": {
      if (!isDay(opts.from) || !isDay(opts.to)) throw new ValidationError("from/to required");
      where = and(owner, gte(tasks.dueDate, opts.from), lte(tasks.dueDate, opts.to));
      break;
    }
    default:
      where = owner;
  }
  const rows = await db.select().from(tasks).where(where).orderBy(...order).limit(500);
  return rows.map(taskDTO);
}

export async function createTask(db: DB, userId: string, input: { title?: unknown; notes?: unknown; dueDate?: unknown }) {
  const [row] = await db
    .insert(tasks)
    .values({ userId, title: cleanTitle(input.title), notes: cleanText(input.notes), dueDate: cleanDay(input.dueDate) })
    .returning();
  return taskDTO(row);
}

export async function updateTask(
  db: DB,
  userId: string,
  id: string,
  input: { title?: unknown; notes?: unknown; dueDate?: unknown; completed?: unknown },
) {
  const set: Partial<typeof tasks.$inferInsert> = { updatedAt: new Date() };
  if (input.title !== undefined) set.title = cleanTitle(input.title);
  if (input.notes !== undefined) set.notes = cleanText(input.notes);
  if (input.dueDate !== undefined) set.dueDate = cleanDay(input.dueDate);
  if (input.completed !== undefined) set.completedAt = input.completed ? new Date() : null;
  const [row] = await db.update(tasks).set(set).where(and(eq(tasks.id, id), eq(tasks.userId, userId))).returning();
  if (!row) throw new NotFoundError("Task not found");
  return taskDTO(row);
}

export async function deleteTask(db: DB, userId: string, id: string) {
  const rows = await db.delete(tasks).where(and(eq(tasks.id, id), eq(tasks.userId, userId))).returning({ id: tasks.id });
  if (!rows.length) throw new NotFoundError("Task not found");
}

/* ------------------------------------------------------------------ notes */

export type NoteDTO = { id: string; title: string; body: string; createdAt: string; updatedAt: string };

const noteDTO = (n: typeof notes.$inferSelect): NoteDTO => ({
  id: n.id,
  title: n.title,
  body: n.body,
  createdAt: n.createdAt.toISOString(),
  updatedAt: n.updatedAt.toISOString(),
});

export async function listNotes(db: DB, userId: string, q?: string): Promise<NoteDTO[]> {
  const owner = eq(notes.userId, userId);
  const term = q?.trim();
  const where = term ? and(owner, or(ilike(notes.title, `%${escapeLike(term)}%`), ilike(notes.body, `%${escapeLike(term)}%`))) : owner;
  const rows = await db.select().from(notes).where(where).orderBy(desc(notes.updatedAt)).limit(500);
  return rows.map(noteDTO);
}

function escapeLike(s: string) {
  return s.replace(/[\\%_]/g, (m) => "\\" + m);
}

export async function createNote(db: DB, userId: string, input: { title?: unknown; body?: unknown }) {
  const [row] = await db
    .insert(notes)
    .values({ userId, title: cleanText(input.title, 300), body: cleanText(input.body, 200_000) })
    .returning();
  return noteDTO(row);
}

export async function updateNote(db: DB, userId: string, id: string, input: { title?: unknown; body?: unknown }) {
  const set: Partial<typeof notes.$inferInsert> = { updatedAt: new Date() };
  if (input.title !== undefined) set.title = cleanText(input.title, 300);
  if (input.body !== undefined) set.body = cleanText(input.body, 200_000);
  const [row] = await db.update(notes).set(set).where(and(eq(notes.id, id), eq(notes.userId, userId))).returning();
  if (!row) throw new NotFoundError("Note not found");
  return noteDTO(row);
}

export async function deleteNote(db: DB, userId: string, id: string) {
  const rows = await db.delete(notes).where(and(eq(notes.id, id), eq(notes.userId, userId))).returning({ id: notes.id });
  if (!rows.length) throw new NotFoundError("Note not found");
}

/* ------------------------------------------------------------------ habits */

export type HabitDTO = { id: string; name: string; createdAt: string; days: string[] };

export async function listHabits(db: DB, userId: string, from: string, to: string): Promise<HabitDTO[]> {
  if (!isDay(from) || !isDay(to)) throw new ValidationError("from/to required");
  const hs = await db
    .select()
    .from(habits)
    .where(and(eq(habits.userId, userId), isNull(habits.archivedAt)))
    .orderBy(asc(habits.createdAt));
  const cs = await db
    .select()
    .from(habitCheckins)
    .where(and(eq(habitCheckins.userId, userId), gte(habitCheckins.day, from), lte(habitCheckins.day, to)));
  return hs.map((h) => ({
    id: h.id,
    name: h.name,
    createdAt: h.createdAt.toISOString(),
    days: cs.filter((c) => c.habitId === h.id).map((c) => c.day).sort(),
  }));
}

export async function createHabit(db: DB, userId: string, input: { name?: unknown }) {
  const [row] = await db.insert(habits).values({ userId, name: cleanTitle(input.name, "Name") }).returning();
  return { id: row.id, name: row.name, createdAt: row.createdAt.toISOString(), days: [] } satisfies HabitDTO;
}

export async function renameHabit(db: DB, userId: string, id: string, input: { name?: unknown }) {
  const [row] = await db
    .update(habits)
    .set({ name: cleanTitle(input.name, "Name") })
    .where(and(eq(habits.id, id), eq(habits.userId, userId)))
    .returning();
  if (!row) throw new NotFoundError("Habit not found");
  return { id: row.id, name: row.name };
}

export async function deleteHabit(db: DB, userId: string, id: string) {
  const rows = await db.delete(habits).where(and(eq(habits.id, id), eq(habits.userId, userId))).returning({ id: habits.id });
  if (!rows.length) throw new NotFoundError("Habit not found");
}

/** Set (or clear) the check-in for a habit on a local calendar day. Idempotent. */
export async function setCheckin(db: DB, userId: string, habitId: string, day: string, done: boolean) {
  if (!isDay(day)) throw new ValidationError("Invalid day");
  const [h] = await db.select({ id: habits.id }).from(habits).where(and(eq(habits.id, habitId), eq(habits.userId, userId)));
  if (!h) throw new NotFoundError("Habit not found");
  if (done) {
    await db.insert(habitCheckins).values({ habitId, userId, day }).onConflictDoNothing();
  } else {
    await db.delete(habitCheckins).where(and(eq(habitCheckins.habitId, habitId), eq(habitCheckins.userId, userId), eq(habitCheckins.day, day)));
  }
  return { habitId, day, done };
}

/* ------------------------------------------------------------------ events */

export type EventDTO = {
  id: string;
  title: string;
  notes: string;
  allDay: boolean;
  startDate: string | null;
  endDate: string | null;
  startAt: string | null;
  endAt: string | null;
};

const eventDTO = (e: typeof events.$inferSelect): EventDTO => ({
  id: e.id,
  title: e.title,
  notes: e.notes,
  allDay: e.allDay,
  startDate: e.startDate,
  endDate: e.endDate,
  startAt: e.startAt?.toISOString() ?? null,
  endAt: e.endAt?.toISOString() ?? null,
});

function cleanInstant(v: unknown, field: string): Date {
  if (typeof v !== "string") throw new ValidationError(`${field} is required`);
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) throw new ValidationError(`${field} is not a valid time`);
  return d;
}

function eventValues(input: Record<string, unknown>) {
  const allDay = Boolean(input.allDay);
  if (allDay) {
    const startDate = cleanDay(input.startDate);
    if (!startDate) throw new ValidationError("Start date is required");
    const endDate = cleanDay(input.endDate) ?? startDate;
    if (endDate < startDate) throw new ValidationError("End date is before start date");
    return { allDay, startDate, endDate, startAt: null, endAt: null };
  }
  const startAt = cleanInstant(input.startAt, "Start time");
  const endAt = input.endAt ? cleanInstant(input.endAt, "End time") : new Date(startAt.getTime() + 60 * 60_000);
  if (endAt < startAt) throw new ValidationError("End time is before start time");
  return { allDay, startDate: null, endDate: null, startAt, endAt };
}

/**
 * Events overlapping [from, to] (inclusive calendar days). Timed events use a
 * ±1 day instant window; the client buckets them into local days precisely.
 */
export async function listEvents(db: DB, userId: string, from: string, to: string): Promise<EventDTO[]> {
  if (!isDay(from) || !isDay(to)) throw new ValidationError("from/to required");
  const lo = new Date(addDays(from, -1) + "T00:00:00Z");
  const hi = new Date(addDays(to, 2) + "T00:00:00Z");
  const rows = await db
    .select()
    .from(events)
    .where(
      and(
        eq(events.userId, userId),
        or(
          and(eq(events.allDay, true), lte(events.startDate, to), gte(events.endDate, from)),
          and(eq(events.allDay, false), lte(events.startAt, hi), gte(events.endAt, lo)),
        ),
      ),
    )
    .orderBy(asc(events.startDate), asc(events.startAt));
  return rows.map(eventDTO);
}

export async function createEvent(db: DB, userId: string, input: Record<string, unknown>) {
  const [row] = await db
    .insert(events)
    .values({ userId, title: cleanTitle(input.title), notes: cleanText(input.notes), ...eventValues(input) })
    .returning();
  return eventDTO(row);
}

export async function updateEvent(db: DB, userId: string, id: string, input: Record<string, unknown>) {
  const [existing] = await db.select().from(events).where(and(eq(events.id, id), eq(events.userId, userId)));
  if (!existing) throw new NotFoundError("Event not found");
  const merged = { ...eventDTO(existing), ...input };
  const [row] = await db
    .update(events)
    .set({ title: cleanTitle(merged.title), notes: cleanText(merged.notes), ...eventValues(merged), updatedAt: new Date() })
    .where(and(eq(events.id, id), eq(events.userId, userId)))
    .returning();
  return eventDTO(row);
}

export async function deleteEvent(db: DB, userId: string, id: string) {
  const rows = await db.delete(events).where(and(eq(events.id, id), eq(events.userId, userId))).returning({ id: events.id });
  if (!rows.length) throw new NotFoundError("Event not found");
}

/* ------------------------------------------------------------------ history */

export async function sessionHistory(db: DB, userId: string, limit = 100) {
  const rows = await db
    .select()
    .from(focusSessions)
    .where(eq(focusSessions.userId, userId))
    .orderBy(desc(focusSessions.endedAt))
    .limit(limit);
  const [totals] = await db
    .select({ count: sql<number>`count(*)::int`, seconds: sql<number>`coalesce(sum(${focusSessions.durationSeconds}), 0)::int` })
    .from(focusSessions)
    .where(eq(focusSessions.userId, userId));
  return {
    totalSessions: totals.count,
    totalSeconds: totals.seconds,
    sessions: rows.map((r) => ({
      id: r.id,
      startedAt: r.startedAt.toISOString(),
      endedAt: r.endedAt.toISOString(),
      durationSeconds: r.durationSeconds,
    })),
  };
}
