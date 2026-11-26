import { describe, expect, it } from "vitest";
import { applyAction, DEFAULT_SETTINGS, reconcile, remainingMs, TimerActionError, type TimerSnapshot } from "@/lib/timer";

let n = 0;
const id = () => `run-${++n}`;

const idle = (): TimerSnapshot => ({
  ...DEFAULT_SETTINGS,
  phase: "focus",
  status: "idle",
  runId: null,
  startedAt: null,
  endsAt: null,
  remainingMs: 25 * 60_000,
  completedFocusCount: 0,
  version: 0,
});

const T0 = new Date("2026-11-18T10:00:00Z");
const at = (min: number) => new Date(T0.getTime() + min * 60_000);

describe("timer rules", () => {
  it("derives remaining time from timestamps, not ticks", () => {
    const t = applyAction(idle(), { type: "start" }, T0, id);
    expect(remainingMs(t, at(10).getTime())).toBe(15 * 60_000);
    // A tab that was asleep for 20 minutes sees the right value immediately.
    expect(remainingMs(t, at(20).getTime())).toBe(5 * 60_000);
  });

  it("pause freezes and resume continues from the remainder", () => {
    let t = applyAction(idle(), { type: "start" }, T0, id);
    t = applyAction(t, { type: "pause" }, at(5), id);
    expect(t.status).toBe("paused");
    expect(remainingMs(t, at(50).getTime())).toBe(20 * 60_000);
    t = applyAction(t, { type: "resume" }, at(50), id);
    expect(remainingMs(t, at(60).getTime())).toBe(10 * 60_000);
  });

  it("completes focus once and starts a short break automatically", () => {
    const t = applyAction(idle(), { type: "start" }, T0, id);
    const r = reconcile(t, at(26), id);
    expect(r.completed).toHaveLength(1);
    expect(r.completed[0].runId).toBe(t.runId);
    expect(r.completed[0].durationSeconds).toBe(25 * 60);
    expect(r.next.phase).toBe("short_break");
    expect(r.next.status).toBe("running");
    // break started when focus ended, not when we noticed
    expect(r.next.startedAt).toBe(at(25).toISOString());
    // reconciling again records nothing new
    const again = reconcile(r.next, at(26), id);
    expect(again.completed).toHaveLength(0);
  });

  it("catches up across several boundaries after a long absence", () => {
    const t = applyAction(idle(), { type: "start" }, T0, id);
    const r = reconcile(t, at(120), id);
    expect(r.completed).toHaveLength(1);
    expect(r.next.phase).toBe("focus");
    expect(r.next.status).toBe("idle");
  });

  it("takes a long break after every Nth focus session", () => {
    let t: TimerSnapshot = { ...idle(), completedFocusCount: 3 };
    t = applyAction(t, { type: "start" }, T0, id);
    expect(reconcile(t, at(25), id).next.phase).toBe("long_break");
  });

  it("skip only applies to breaks; end discards the run", () => {
    expect(() => applyAction(idle(), { type: "skip" }, T0, id)).toThrow(TimerActionError);
    const running = applyAction(idle(), { type: "start" }, T0, id);
    const ended = applyAction(running, { type: "end" }, at(3), id);
    expect(ended.status).toBe("idle");
    expect(ended.runId).toBeNull();
    expect(reconcile(ended, at(60), id).completed).toHaveLength(0);
    const brk = reconcile(running, at(25), id).next;
    const skipped = applyAction(brk, { type: "skip" }, at(26), id);
    expect(skipped.phase).toBe("focus");
    expect(skipped.status).toBe("idle");
  });
});
