"use client";

import { useState } from "react";
import { formatClock, isBreak, LIMITS, phaseDurationMs, phaseLabel } from "@/lib/timer";
import type { useTimer } from "@/hooks/useTimer";

export function FocusPanel({ timer }: { timer: ReturnType<typeof useTimer> }) {
  const t = timer.timer;
  const [editing, setEditing] = useState(false);
  if (!t) return <p className="muted">Loading timer…</p>;
  const total = phaseDurationMs(t.phase, t);
  const progress = total ? 1 - timer.remaining / total : 0;
  const cyclePos = (t.completedFocusCount % t.longBreakEvery) + (t.phase === "focus" ? 1 : 0);

  return (
    <div className="focus-panel">
      <div className="clock-card" data-phase={t.phase}>
        <p className="clock-phase">{t.status === "paused" ? `${phaseLabel(t.phase)} · paused` : phaseLabel(t.phase)}</p>
        <p className="clock" data-testid="focus-clock" aria-live="off">
          {formatClock(timer.remaining)}
        </p>
        <div className="progress" role="progressbar" aria-label={`${phaseLabel(t.phase)} progress`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)}>
          <span style={{ width: `${Math.max(0, Math.min(1, progress)) * 100}%` }} />
        </div>
        <p className="muted small">
          {t.phase === "focus"
            ? `Session ${Math.max(1, cyclePos)} of ${t.longBreakEvery} before a long break`
            : "Stretch, sip something warm, look out the window."}
        </p>
      </div>

      <div className="button-row">
        {t.status === "idle" && (
          <button className="primary" type="button" onClick={() => timer.act("start")} disabled={timer.pending}>
            {isBreak(t.phase) ? "Start break" : "Start focus"}
          </button>
        )}
        {t.status === "running" && (
          <button className="primary" type="button" onClick={() => timer.act("pause")} disabled={timer.pending}>
            Pause
          </button>
        )}
        {t.status === "paused" && (
          <button className="primary" type="button" onClick={() => timer.act("resume")} disabled={timer.pending}>
            Resume
          </button>
        )}
        {isBreak(t.phase) && (
          <button type="button" onClick={() => timer.act("skip")} disabled={timer.pending}>
            Skip break
          </button>
        )}
        {(t.status !== "idle" || isBreak(t.phase)) && (
          <button type="button" className="quiet" onClick={() => timer.act("end")} disabled={timer.pending}>
            End session
          </button>
        )}
      </div>
      {timer.error && <p className="error">{(timer.error as Error).message}</p>}
      <p className="muted small">You can close this panel — the time keeps going, and the room shows what&rsquo;s left.</p>

      <details className="settings" open={editing} onToggle={(e) => setEditing((e.target as HTMLDetailsElement).open)}>
        <summary>Durations</summary>
        <form
          className="settings-form"
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            timer.saveSettings({
              focusMinutes: Number(f.get("focus")),
              shortBreakMinutes: Number(f.get("short")),
              longBreakMinutes: Number(f.get("long")),
              longBreakEvery: Number(f.get("every")),
            });
            setEditing(false);
          }}
        >
          <label>
            Focus <span className="muted">min</span>
            <input name="focus" type="number" min={LIMITS.minMinutes} max={LIMITS.maxMinutes} defaultValue={t.focusMinutes} required />
          </label>
          <label>
            Short break <span className="muted">min</span>
            <input name="short" type="number" min={LIMITS.minMinutes} max={LIMITS.maxMinutes} defaultValue={t.shortBreakMinutes} required />
          </label>
          <label>
            Long break <span className="muted">min</span>
            <input name="long" type="number" min={LIMITS.minMinutes} max={LIMITS.maxMinutes} defaultValue={t.longBreakMinutes} required />
          </label>
          <label>
            Long break every
            <input name="every" type="number" min={1} max={12} defaultValue={t.longBreakEvery} required />
          </label>
          <button type="submit" className="primary">
            Save durations
          </button>
          <p className="muted small">A running session keeps its length; changes apply from the next one.</p>
        </form>
      </details>
    </div>
  );
}
