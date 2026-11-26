"use client";

import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { dayOf, formatDayLong } from "@/lib/dates";

type History = { totalSessions: number; totalSeconds: number; sessions: { id: string; startedAt: string; endedAt: string; durationSeconds: number }[] };

function duration(sec: number) {
  const h = Math.floor(sec / 3600);
  const m = Math.round((sec % 3600) / 60);
  return h ? `${h} h ${m} min` : `${m} min`;
}

export function HistoryPanel() {
  const q = useQuery({ queryKey: ["sessions"], queryFn: () => api<History>("/api/sessions") });
  if (q.isLoading) return <p className="muted">Loading…</p>;
  if (q.error || !q.data) return <p className="error">Couldn&rsquo;t load your history.</p>;
  const { totalSessions, totalSeconds, sessions } = q.data;
  const groups = new Map<string, History["sessions"]>();
  for (const s of sessions) {
    const d = dayOf(new Date(s.endedAt));
    groups.set(d, [...(groups.get(d) ?? []), s]);
  }
  const time = (iso: string) => new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" }).format(new Date(iso));
  return (
    <div className="history">
      <div className="stats">
        <div>
          <span className="stat" data-testid="history-total-sessions">
            {totalSessions}
          </span>
          <span className="muted small">focus sessions</span>
        </div>
        <div>
          <span className="stat" data-testid="history-total-time">
            {duration(totalSeconds)}
          </span>
          <span className="muted small">focused in total</span>
        </div>
      </div>
      {sessions.length === 0 && <p className="empty">Completed focus sessions will appear here.</p>}
      {[...groups.entries()].map(([day, list]) => (
        <section key={day} className="history-day">
          <h3>{formatDayLong(day)}</h3>
          <ul>
            {list.map((s) => (
              <li key={s.id} className="history-item">
                <span>
                  {time(s.startedAt)} – {time(s.endedAt)}
                </span>
                <span className="muted">{duration(s.durationSeconds)}</span>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
