/**
 * Pomodoro rules shared by server and client. Time is always derived from
 * persisted timestamps, never accumulated by ticking, so a backgrounded tab,
 * a reload or a second tab all agree on what's left.
 */

export type Phase = "focus" | "short_break" | "long_break";
export type Status = "idle" | "running" | "paused";

export type TimerSettings = {
  focusMinutes: number;
  shortBreakMinutes: number;
  longBreakMinutes: number;
  longBreakEvery: number;
};

export type TimerSnapshot = TimerSettings & {
  phase: Phase;
  status: Status;
  runId: string | null;
  startedAt: string | null; // ISO
  endsAt: string | null; // ISO, set while running
  remainingMs: number | null; // set while paused / idle
  completedFocusCount: number;
  version: number;
};

export const DEFAULT_SETTINGS: TimerSettings = { focusMinutes: 25, shortBreakMinutes: 5, longBreakMinutes: 15, longBreakEvery: 4 };

export const LIMITS = { minMinutes: 1, maxMinutes: 180 };

export function phaseDurationMs(phase: Phase, s: TimerSettings): number {
  const m = phase === "focus" ? s.focusMinutes : phase === "short_break" ? s.shortBreakMinutes : s.longBreakMinutes;
  return Math.round(m * 60_000);
}

export function remainingMs(t: TimerSnapshot, nowMs: number): number {
  if (t.status === "running" && t.endsAt) return Math.max(0, Date.parse(t.endsAt) - nowMs);
  if (t.remainingMs != null) return Math.max(0, t.remainingMs);
  return phaseDurationMs(t.phase, t);
}

export function isBreak(p: Phase) {
  return p !== "focus";
}

export function phaseLabel(p: Phase) {
  return p === "focus" ? "Focus" : p === "short_break" ? "Short break" : "Long break";
}

export function formatClock(ms: number): string {
  const total = Math.ceil(ms / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const mm = String(m).padStart(h ? 2 : 1, "0");
  const ss = String(s).padStart(2, "0");
  return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

export type CompletedRun = { runId: string; startedAt: Date; endedAt: Date; durationSeconds: number };

/**
 * Advance a running timer past every phase boundary that has elapsed by `now`.
 * Returns the new snapshot plus any focus runs that completed (to be recorded
 * exactly once, keyed by runId). Breaks start automatically after focus; after
 * a break the timer waits, idle, for the next focus session.
 */
export function reconcile(
  t: TimerSnapshot,
  now: Date,
  newRunId: () => string,
): { next: TimerSnapshot; completed: CompletedRun[]; changed: boolean } {
  let cur = { ...t };
  const completed: CompletedRun[] = [];
  let changed = false;
  let guard = 0;
  while (cur.status === "running" && cur.endsAt && Date.parse(cur.endsAt) <= now.getTime() && guard++ < 50) {
    changed = true;
    const endedAt = new Date(cur.endsAt);
    if (cur.phase === "focus") {
      const startedAt = cur.startedAt ? new Date(cur.startedAt) : new Date(endedAt.getTime() - phaseDurationMs("focus", cur));
      if (cur.runId) {
        completed.push({ runId: cur.runId, startedAt, endedAt, durationSeconds: Math.round(phaseDurationMs("focus", cur) / 1000) });
      }
      const count = cur.completedFocusCount + 1;
      const phase: Phase = count % Math.max(1, cur.longBreakEvery) === 0 ? "long_break" : "short_break";
      cur = {
        ...cur,
        completedFocusCount: count,
        phase,
        status: "running",
        runId: newRunId(),
        startedAt: endedAt.toISOString(),
        endsAt: new Date(endedAt.getTime() + phaseDurationMs(phase, cur)).toISOString(),
        remainingMs: null,
      };
    } else {
      cur = { ...cur, phase: "focus", status: "idle", runId: null, startedAt: null, endsAt: null, remainingMs: phaseDurationMs("focus", cur) };
    }
  }
  if (changed) cur.version = t.version + 1;
  return { next: cur, completed, changed };
}

export type TimerAction =
  | { type: "start" }
  | { type: "pause" }
  | { type: "resume" }
  | { type: "skip" }
  | { type: "end" }
  | { type: "complete" };

export class TimerActionError extends Error {}

/** Apply a user action to an already-reconciled snapshot. */
export function applyAction(t: TimerSnapshot, action: TimerAction, now: Date, newRunId: () => string): TimerSnapshot {
  const bump = (n: TimerSnapshot): TimerSnapshot => ({ ...n, version: t.version + 1 });
  switch (action.type) {
    case "start": {
      if (t.status !== "idle") throw new TimerActionError("Timer is already running");
      const dur = t.remainingMs ?? phaseDurationMs(t.phase, t);
      return bump({ ...t, status: "running", runId: newRunId(), startedAt: now.toISOString(), endsAt: new Date(now.getTime() + dur).toISOString(), remainingMs: null });
    }
    case "pause": {
      if (t.status !== "running" || !t.endsAt) throw new TimerActionError("Timer is not running");
      return bump({ ...t, status: "paused", remainingMs: Math.max(0, Date.parse(t.endsAt) - now.getTime()), endsAt: null });
    }
    case "resume": {
      if (t.status !== "paused") throw new TimerActionError("Timer is not paused");
      return bump({ ...t, status: "running", endsAt: new Date(now.getTime() + (t.remainingMs ?? 0)).toISOString(), remainingMs: null });
    }
    case "skip": {
      if (!isBreak(t.phase)) throw new TimerActionError("Only breaks can be skipped");
      return bump({ ...t, phase: "focus", status: "idle", runId: null, startedAt: null, endsAt: null, remainingMs: phaseDurationMs("focus", t) });
    }
    case "end": {
      // Ends the current session without recording it; the next focus starts fresh.
      return bump({ ...t, phase: "focus", status: "idle", runId: null, startedAt: null, endsAt: null, remainingMs: phaseDurationMs("focus", t) });
    }
    case "complete":
      // Completion itself happens in reconcile(); this is a no-op "check now".
      return t;
  }
}

export function clampMinutes(v: unknown, fallback: number): number {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(LIMITS.maxMinutes, Math.max(LIMITS.minMinutes, Math.round(n)));
}
