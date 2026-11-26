import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import * as schema from "@/db/schema";
import {
  applyAction,
  clampMinutes,
  phaseDurationMs,
  reconcile,
  type Phase,
  type Status,
  type TimerAction,
  type TimerSettings,
  type TimerSnapshot,
} from "@/lib/timer";
import type { DB } from "./workspace";

const { timerState, focusSessions } = schema;
type Row = typeof timerState.$inferSelect;
type Tx = Parameters<Parameters<DB["transaction"]>[0]>[0];

function toSnapshot(r: Row): TimerSnapshot {
  return {
    phase: r.phase as Phase,
    status: r.status as Status,
    runId: r.runId,
    startedAt: r.startedAt?.toISOString() ?? null,
    endsAt: r.endsAt?.toISOString() ?? null,
    remainingMs: r.remainingMs,
    focusMinutes: r.focusMinutes,
    shortBreakMinutes: r.shortBreakMinutes,
    longBreakMinutes: r.longBreakMinutes,
    longBreakEvery: r.longBreakEvery,
    completedFocusCount: r.completedFocusCount,
    version: r.version,
  };
}

function toRow(t: TimerSnapshot) {
  return {
    phase: t.phase,
    status: t.status,
    runId: t.runId,
    startedAt: t.startedAt ? new Date(t.startedAt) : null,
    endsAt: t.endsAt ? new Date(t.endsAt) : null,
    remainingMs: t.remainingMs,
    focusMinutes: t.focusMinutes,
    shortBreakMinutes: t.shortBreakMinutes,
    longBreakMinutes: t.longBreakMinutes,
    longBreakEvery: t.longBreakEvery,
    completedFocusCount: t.completedFocusCount,
    version: t.version,
    updatedAt: new Date(),
  };
}

/** Lock (creating if needed) the user's timer row for the rest of the transaction. */
async function lockTimer(tx: Tx, userId: string): Promise<Row> {
  await tx.insert(timerState).values({ userId, remainingMs: 25 * 60_000 }).onConflictDoNothing();
  const [row] = await tx.select().from(timerState).where(eq(timerState.userId, userId)).for("update");
  return row;
}

/**
 * Reconcile against the clock and persist. Completed focus runs are inserted
 * with ON CONFLICT DO NOTHING on the unique runId, and the row lock serialises
 * concurrent tabs, so each session is recorded exactly once.
 */
async function reconcileLocked(tx: Tx, userId: string, row: Row, now: Date) {
  const { next, completed, changed } = reconcile(toSnapshot(row), now, randomUUID);
  for (const run of completed) {
    await tx
      .insert(focusSessions)
      .values({ userId, runId: run.runId, startedAt: run.startedAt, endedAt: run.endedAt, durationSeconds: run.durationSeconds })
      .onConflictDoNothing({ target: focusSessions.runId });
  }
  if (changed) await tx.update(timerState).set(toRow(next)).where(eq(timerState.userId, userId));
  return { snapshot: next, recorded: completed.length };
}

export type TimerResponse = { timer: TimerSnapshot; serverNow: string; recorded: number };

export async function getTimer(db: DB, userId: string, now = new Date()): Promise<TimerResponse> {
  return db.transaction(async (tx) => {
    const row = await lockTimer(tx, userId);
    const { snapshot, recorded } = await reconcileLocked(tx, userId, row, now);
    return { timer: snapshot, serverNow: now.toISOString(), recorded };
  });
}

export async function timerAction(db: DB, userId: string, action: TimerAction, now = new Date()): Promise<TimerResponse> {
  return db.transaction(async (tx) => {
    const row = await lockTimer(tx, userId);
    const { snapshot, recorded } = await reconcileLocked(tx, userId, row, now);
    const next = applyAction(snapshot, action, now, randomUUID);
    if (next !== snapshot) await tx.update(timerState).set(toRow(next)).where(eq(timerState.userId, userId));
    return { timer: next, serverNow: now.toISOString(), recorded };
  });
}

export async function updateTimerSettings(db: DB, userId: string, input: Partial<Record<keyof TimerSettings, unknown>>, now = new Date()) {
  return db.transaction(async (tx) => {
    const row = await lockTimer(tx, userId);
    const { snapshot } = await reconcileLocked(tx, userId, row, now);
    const settings: TimerSettings = {
      focusMinutes: clampMinutes(input.focusMinutes ?? snapshot.focusMinutes, snapshot.focusMinutes),
      shortBreakMinutes: clampMinutes(input.shortBreakMinutes ?? snapshot.shortBreakMinutes, snapshot.shortBreakMinutes),
      longBreakMinutes: clampMinutes(input.longBreakMinutes ?? snapshot.longBreakMinutes, snapshot.longBreakMinutes),
      longBreakEvery: Math.min(12, Math.max(1, Math.round(Number(input.longBreakEvery ?? snapshot.longBreakEvery)) || 4)),
    };
    let next: TimerSnapshot = { ...snapshot, ...settings, version: snapshot.version + 1 };
    // An idle timer shows the new duration immediately; running/paused sessions keep theirs.
    if (next.status === "idle") next = { ...next, remainingMs: phaseDurationMs(next.phase, next) };
    await tx.update(timerState).set(toRow(next)).where(eq(timerState.userId, userId));
    return { timer: next, serverNow: now.toISOString(), recorded: 0 } satisfies TimerResponse;
  });
}
