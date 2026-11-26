"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { addDays, formatDayLong, today as todayFn, weekday } from "@/lib/dates";
import { broadcast } from "@/hooks/sync";
import { IconTrash } from "@/components/workspace/icons";

type Habit = { id: string; name: string; days: string[] };
const DAYS = 14;
const DOW = ["S", "M", "T", "W", "T", "F", "S"];

/** Habits without pressure: check off a day, fix a mistake, glance at the last two weeks. */
export function HabitsPanel() {
  const qc = useQueryClient();
  const today = todayFn();
  const from = addDays(today, -(DAYS - 1));
  const days = Array.from({ length: DAYS }, (_, i) => addDays(from, i));
  const key = ["habits", from, today];
  const q = useQuery({ queryKey: key, queryFn: () => api<Habit[]>(`/api/habits?from=${from}&to=${today}`) });
  const [name, setName] = useState("");
  const done = () => {
    qc.invalidateQueries({ queryKey: ["habits"] });
    broadcast([["habits"]]);
  };
  const create = useMutation({ mutationFn: (n: string) => api<Habit>("/api/habits", { body: { name: n } }), onSuccess: done });
  const remove = useMutation({ mutationFn: (id: string) => api(`/api/habits/${id}`, { method: "DELETE" }), onSuccess: done });
  const check = useMutation({
    mutationFn: (v: { id: string; day: string; done: boolean }) => api(`/api/habits/${v.id}/checkins`, { method: "PUT", body: { day: v.day, done: v.done } }),
    onMutate: async (v) => {
      await qc.cancelQueries({ queryKey: key });
      const prev = qc.getQueryData<Habit[]>(key);
      qc.setQueryData<Habit[]>(key, (list) =>
        list?.map((h) => (h.id === v.id ? { ...h, days: v.done ? [...h.days, v.day] : h.days.filter((d) => d !== v.day) } : h)),
      );
      return { prev };
    },
    onError: (_e, _v, ctx) => ctx?.prev && qc.setQueryData(key, ctx.prev),
    onSettled: done,
  });

  return (
    <div className="habits">
      <p className="muted small">Little things, at your own pace. Missed days are just days.</p>
      <form
        className="add-row"
        onSubmit={(e) => {
          e.preventDefault();
          if (name.trim()) create.mutate(name, { onSuccess: () => setName("") });
        }}
      >
        <label className="sr-only" htmlFor="new-habit">
          New habit
        </label>
        <input id="new-habit" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Drink water, stretch" maxLength={200} />
        <button type="submit" className="primary" disabled={!name.trim()}>
          Add
        </button>
      </form>
      {q.data?.length === 0 && <p className="empty">No habits yet.</p>}
      <ul className="habit-list">
        {q.data?.map((h) => {
          const doneToday = h.days.includes(today);
          return (
            <li key={h.id} className="habit">
              <div className="habit-head">
                <label className="habit-today">
                  <input type="checkbox" checked={doneToday} onChange={() => check.mutate({ id: h.id, day: today, done: !doneToday })} />
                  <span>{h.name}</span>
                </label>
                <button type="button" className="icon-button" onClick={() => remove.mutate(h.id)} aria-label={`Delete habit “${h.name}”`}>
                  <IconTrash />
                </button>
              </div>
              <div className="habit-history" role="group" aria-label={`${h.name}: last ${DAYS} days`}>
                {days.map((d) => {
                  const on = h.days.includes(d);
                  return (
                    <button
                      key={d}
                      type="button"
                      className="habit-day"
                      data-on={on ? "true" : "false"}
                      data-today={d === today ? "true" : "false"}
                      aria-pressed={on}
                      aria-label={`${formatDayLong(d)}: ${on ? "done" : "not done"}`}
                      title={formatDayLong(d)}
                      onClick={() => check.mutate({ id: h.id, day: d, done: !on })}
                    >
                      <span aria-hidden="true">{DOW[weekday(d)]}</span>
                    </button>
                  );
                })}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
