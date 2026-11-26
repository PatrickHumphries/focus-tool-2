"use client";

import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { addMonths, dayOf, formatDayLong, formatMonth, monthGrid, monthStart, today as todayFn, type Day } from "@/lib/dates";
import { broadcast } from "@/hooks/sync";
import { IconChevron, IconEdit, IconPlus, IconTrash } from "@/components/workspace/icons";
import { TaskRow, useTaskMutations, type Task } from "./TasksPanel";

type AppEvent = { id: string; title: string; notes: string; allDay: boolean; startDate: string | null; endDate: string | null; startAt: string | null; endAt: string | null };
type GEvent = { id: string; title: string; allDay: boolean; startDate: string | null; endDate: string | null; startAt: string | null; endAt: string | null; link: string | null };
type GStatus = { configured: boolean; connected: boolean; status: "connected" | "needs_reconnect" | null; accountLabel: string | null };
type GEvents = { state: "ok" | "not_connected" | "needs_reconnect" | "unavailable"; events: GEvent[]; message?: string };

type Entry =
  | { kind: "task"; key: string; title: string; task: Task }
  | { kind: "event" | "google"; key: string; title: string; allDay: boolean; startDay: Day; endDay: Day; startAt: string | null; endAt: string | null; event?: AppEvent; link?: string | null };

const NOTICES: Record<string, { text: string; tone: "ok" | "warn" }> = {
  connected: { text: "Google Calendar connected. Its events now appear alongside yours.", tone: "ok" },
  declined: { text: "Google Calendar wasn't connected. Everything here still works without it.", tone: "warn" },
  error: { text: "Google didn't complete the connection. You can try again any time.", tone: "warn" },
  expired: { text: "That connection attempt expired. Please try again.", tone: "warn" },
  not_configured: { text: "Google Calendar isn't configured on this server yet.", tone: "warn" },
};

function timedSpan(startAt: string, endAt: string | null): [Day, Day] {
  const s = new Date(startAt);
  const e = new Date(Math.max(s.getTime(), new Date(endAt ?? startAt).getTime() - 1));
  return [dayOf(s), dayOf(e)];
}

function timeLabel(iso: string) {
  return new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" }).format(new Date(iso));
}

export function CalendarPanel({ notice }: { notice?: string | null }) {
  const qc = useQueryClient();
  const today = todayFn();
  const [selected, setSelected] = useState<Day>(today);
  const [month, setMonth] = useState<Day>(monthStart(today));
  const [editing, setEditing] = useState<AppEvent | "new" | null>(null);
  const [dismissed, setDismissed] = useState(false);
  const grid = useMemo(() => monthGrid(month), [month]);
  const from = grid[0];
  const to = grid[grid.length - 1];

  const tasksQ = useQuery({ queryKey: ["tasks", "range", from, to], queryFn: () => api<Task[]>(`/api/tasks?view=range&from=${from}&to=${to}`) });
  const eventsQ = useQuery({ queryKey: ["events", from, to], queryFn: () => api<AppEvent[]>(`/api/events?from=${from}&to=${to}`) });
  const statusQ = useQuery({ queryKey: ["gcal-status"], queryFn: () => api<GStatus>("/api/calendar/google/status") });
  const gQ = useQuery({
    queryKey: ["gcal", from, to],
    queryFn: () => api<GEvents>(`/api/calendar/google/events?from=${from}&to=${to}`),
    enabled: Boolean(statusQ.data?.connected),
    retry: false,
  });

  const disconnect = useMutation({
    mutationFn: () => api("/api/calendar/google/disconnect", { method: "POST" }),
    onSuccess: () => {
      qc.removeQueries({ queryKey: ["gcal"] });
      qc.invalidateQueries({ queryKey: ["gcal-status"] });
      broadcast([["gcal-status"], ["gcal"]]);
    },
  });
  const taskMut = useTaskMutations();

  const entries = useMemo(() => {
    const out: Entry[] = [];
    for (const t of tasksQ.data ?? []) if (t.dueDate) out.push({ kind: "task", key: `t-${t.id}`, title: t.title, task: t });
    for (const e of eventsQ.data ?? []) {
      const [s, en] = e.allDay ? [e.startDate!, e.endDate ?? e.startDate!] : timedSpan(e.startAt!, e.endAt);
      out.push({ kind: "event", key: `e-${e.id}`, title: e.title, allDay: e.allDay, startDay: s, endDay: en, startAt: e.startAt, endAt: e.endAt, event: e });
    }
    if (statusQ.data?.connected && gQ.data?.state === "ok") {
      for (const g of gQ.data.events) {
        const [s, en] = g.allDay ? [g.startDate!, g.endDate ?? g.startDate!] : timedSpan(g.startAt!, g.endAt);
        out.push({ kind: "google", key: `g-${g.id}`, title: g.title, allDay: g.allDay, startDay: s, endDay: en, startAt: g.startAt, endAt: g.endAt, link: g.link });
      }
    }
    return out;
  }, [tasksQ.data, eventsQ.data, gQ.data, statusQ.data]);

  const onDay = (d: Day) =>
    entries
      .filter((e) => (e.kind === "task" ? e.task.dueDate === d : e.startDay <= d && d <= e.endDay))
      .sort((a, b) => {
        const rank = (e: Entry) => (e.kind === "task" ? 1 : e.allDay ? 0 : 2);
        if (rank(a) !== rank(b)) return rank(a) - rank(b);
        const ta = a.kind !== "task" && a.startAt ? a.startAt : "";
        const tb = b.kind !== "task" && b.startAt ? b.startAt : "";
        return ta.localeCompare(tb);
      });

  const agenda = onDay(selected);
  const n = notice && NOTICES[notice] && !dismissed ? NOTICES[notice] : null;
  const gs = statusQ.data;

  return (
    <div className="calendar">
      {n && (
        <div className={`banner ${n.tone}`} role="status">
          <span>{n.text}</span>
          <button type="button" className="link" onClick={() => setDismissed(true)}>
            Dismiss
          </button>
        </div>
      )}

      <div className="month-nav">
        <button type="button" className="icon-button" onClick={() => setMonth(addMonths(month, -1))} aria-label="Previous month">
          <IconChevron dir="left" />
        </button>
        <h3 aria-live="polite">{formatMonth(month)}</h3>
        <button type="button" className="icon-button" onClick={() => setMonth(addMonths(month, 1))} aria-label="Next month">
          <IconChevron />
        </button>
        <button
          type="button"
          className="link"
          onClick={() => {
            setMonth(monthStart(today));
            setSelected(today);
          }}
        >
          Today
        </button>
      </div>

      <div className="month-grid" role="grid" aria-label={formatMonth(month)}>
        {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
          <div key={d} className="dow" role="columnheader" aria-hidden="true">
            {d}
          </div>
        ))}
        {grid.map((d) => {
          const items = onDay(d);
          const kinds = new Set(items.map((i) => i.kind));
          return (
            <button
              key={d}
              type="button"
              role="gridcell"
              className="day"
              data-day={d}
              data-outside={d.slice(0, 7) !== month.slice(0, 7) ? "true" : "false"}
              data-today={d === today ? "true" : "false"}
              aria-selected={d === selected}
              aria-label={`${formatDayLong(d)}${items.length ? `, ${items.length} item${items.length > 1 ? "s" : ""}` : ""}`}
              onClick={() => {
                setSelected(d);
                if (d.slice(0, 7) !== month.slice(0, 7)) setMonth(monthStart(d));
              }}
            >
              <span className="day-num">{Number(d.slice(8))}</span>
              <span className="day-dots" aria-hidden="true">
                {kinds.has("task") && <i data-kind="task" />}
                {kinds.has("event") && <i data-kind="event" />}
                {kinds.has("google") && <i data-kind="google" />}
              </span>
            </button>
          );
        })}
      </div>
      <p className="legend" aria-hidden="true">
        <span>
          <i data-kind="task" /> Task
        </span>
        <span>
          <i data-kind="event" /> Event
        </span>
        <span>
          <i data-kind="google" /> Google
        </span>
      </p>

      <section className="agenda" aria-labelledby="agenda-title">
        <div className="agenda-head">
          <h3 id="agenda-title">{formatDayLong(selected)}</h3>
          <button type="button" className="primary icon-text" onClick={() => setEditing("new")}>
            <IconPlus /> Event
          </button>
        </div>
        {editing && (
          <EventForm
            day={selected}
            event={editing === "new" ? null : editing}
            onDone={() => setEditing(null)}
          />
        )}
        {agenda.length === 0 && !editing && <p className="empty">A clear day.</p>}
        <ul className="agenda-list">
          {agenda.map((e) =>
            e.kind === "task" ? (
              <li key={e.key} className="agenda-item" data-source="task">
                <span className="source" data-kind="task">
                  Task
                </span>
                <ul className="task-list">
                  <TaskRow
                    task={e.task}
                    today={today}
                    onToggle={() => taskMut.update.mutate({ id: e.task.id, completed: !e.task.completedAt })}
                    onSave={(b) => taskMut.update.mutate({ id: e.task.id, ...b })}
                    onDelete={() => taskMut.remove.mutate(e.task.id)}
                  />
                </ul>
              </li>
            ) : (
              <li key={e.key} className="agenda-item" data-source={e.kind}>
                <span className="source" data-kind={e.kind}>
                  {e.kind === "google" ? "Google" : "Event"}
                </span>
                <div className="agenda-main">
                  <span className="agenda-title">{e.title}</span>
                  <span className="muted small">
                    {e.allDay
                      ? e.startDay === e.endDay
                        ? "All day"
                        : `All day · until ${formatDayLong(e.endDay)}`
                      : `${timeLabel(e.startAt!)} – ${timeLabel(e.endAt ?? e.startAt!)}`}
                  </span>
                </div>
                {e.kind === "event" && e.event && (
                  <EventActions event={e.event} onEdit={() => setEditing(e.event!)} />
                )}
                {e.kind === "google" && e.link && (
                  <a className="link small" href={e.link} target="_blank" rel="noreferrer">
                    Open
                  </a>
                )}
              </li>
            ),
          )}
        </ul>
      </section>

      <section className="gcal" aria-labelledby="gcal-title">
        <h3 id="gcal-title">Google Calendar</h3>
        {!gs && <p className="muted small">Checking…</p>}
        {gs && !gs.connected && (
          <>
            <p className="muted small">Optional. Shows events from your primary Google calendar here, read-only. Your sign-in stays the same.</p>
            <a className={`button ${gs.configured ? "" : "disabled"}`} href="/api/calendar/google/connect" aria-disabled={!gs.configured} onClick={(ev) => !gs.configured && ev.preventDefault()}>
              Connect Google Calendar
            </a>
            {!gs.configured && <p className="muted small">Not configured on this server.</p>}
          </>
        )}
        {gs?.connected && (
          <>
            <p className="small">
              {gs.status === "needs_reconnect" || gQ.data?.state === "needs_reconnect" ? (
                <span className="warn-text">Access expired — reconnect to see Google events.</span>
              ) : (
                <>
                  Connected{gs.accountLabel ? <> as <strong>{gs.accountLabel}</strong></> : null}.
                </>
              )}
            </p>
            {gQ.data?.state === "unavailable" && <p className="warn-text small">{gQ.data.message} Your own events are unaffected.</p>}
            {gQ.isError && <p className="warn-text small">Google Calendar is unavailable right now. Your own events are unaffected.</p>}
            <div className="button-row">
              <a className="button" href="/api/calendar/google/connect">
                Reconnect
              </a>
              <button type="button" onClick={() => disconnect.mutate()} disabled={disconnect.isPending}>
                Disconnect
              </button>
            </div>
          </>
        )}
      </section>
    </div>
  );
}

function EventActions({ event, onEdit }: { event: AppEvent; onEdit: () => void }) {
  const qc = useQueryClient();
  const del = useMutation({
    mutationFn: () => api(`/api/events/${event.id}`, { method: "DELETE" }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["events"] });
      broadcast([["events"]]);
    },
  });
  return (
    <>
      <button type="button" className="icon-button" onClick={onEdit} aria-label={`Edit “${event.title}”`}>
        <IconEdit />
      </button>
      <button type="button" className="icon-button" onClick={() => del.mutate()} aria-label={`Delete “${event.title}”`}>
        <IconTrash />
      </button>
    </>
  );
}

function toLocalParts(iso: string | null, fallbackDay: Day, fallbackTime: string): [Day, string] {
  if (!iso) return [fallbackDay, fallbackTime];
  const d = new Date(iso);
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  return [dayOf(d), `${hh}:${mm}`];
}

function EventForm({ day, event, onDone }: { day: Day; event: AppEvent | null; onDone: () => void }) {
  const qc = useQueryClient();
  const [allDay, setAllDay] = useState(event?.allDay ?? false);
  const [sDay, sTime] = toLocalParts(event?.startAt ?? null, event?.startDate ?? day, "09:00");
  const [eDay, eTime] = toLocalParts(event?.endAt ?? null, event?.endDate ?? day, "10:00");
  const save = useMutation({
    mutationFn: (body: Record<string, unknown>) =>
      event ? api(`/api/events/${event.id}`, { method: "PATCH", body }) : api("/api/events", { body }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["events"] });
      broadcast([["events"]]);
      onDone();
    },
  });
  return (
    <form
      className="event-form"
      onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        const title = String(f.get("title"));
        const notes = String(f.get("notes") ?? "");
        const start = String(f.get("start"));
        const end = String(f.get("end") || start);
        if (allDay) save.mutate({ title, notes, allDay: true, startDate: start, endDate: end });
        else {
          // Local wall-clock time in the viewer's timezone -> instant.
          const startAt = new Date(`${start}T${f.get("startTime")}`).toISOString();
          const endAt = new Date(`${end}T${f.get("endTime")}`).toISOString();
          save.mutate({ title, notes, allDay: false, startAt, endAt });
        }
      }}
    >
      <label>
        Title
        <input name="title" defaultValue={event?.title ?? ""} required maxLength={500} autoFocus />
      </label>
      <label className="check">
        <input type="checkbox" checked={allDay} onChange={(e) => setAllDay(e.target.checked)} /> All day
      </label>
      <div className="form-grid">
        <label>
          {allDay ? "Starts" : "Date"}
          <input name="start" type="date" defaultValue={allDay ? (event?.startDate ?? sDay) : sDay} required />
        </label>
        {allDay ? (
          <label>
            Ends
            <input name="end" type="date" defaultValue={event?.endDate ?? eDay} />
          </label>
        ) : (
          <>
            <input type="hidden" name="end" value="" />
            <label>
              From
              <input name="startTime" type="time" defaultValue={sTime} required />
            </label>
            <label>
              To
              <input name="endTime" type="time" defaultValue={eTime} required />
            </label>
          </>
        )}
      </div>
      <label>
        Notes
        <textarea name="notes" defaultValue={event?.notes ?? ""} rows={2} />
      </label>
      {save.error && <p className="error">{(save.error as Error).message}</p>}
      <div className="button-row">
        <button type="submit" className="primary" disabled={save.isPending}>
          {event ? "Save event" : "Add event"}
        </button>
        <button type="button" onClick={onDone}>
          Cancel
        </button>
      </div>
    </form>
  );
}
