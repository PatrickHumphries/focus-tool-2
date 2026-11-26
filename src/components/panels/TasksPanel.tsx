"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { compareDays, formatDayShort, today as todayFn } from "@/lib/dates";
import { broadcast } from "@/hooks/sync";
import { IconEdit, IconTrash } from "@/components/workspace/icons";

export type Task = { id: string; title: string; notes: string; dueDate: string | null; completedAt: string | null };
type View = "today" | "upcoming" | "completed";

export function useTaskMutations() {
  const qc = useQueryClient();
  const done = () => {
    // Tasks list views and the calendar all read from the same records.
    qc.invalidateQueries({ queryKey: ["tasks"] });
    broadcast([["tasks"]]);
  };
  const create = useMutation({ mutationFn: (b: Partial<Task>) => api<Task>("/api/tasks", { body: b }), onSuccess: done });
  type Patch = Partial<Task> & { id: string; completed?: boolean };
  const update = useMutation({
    mutationFn: ({ id, ...b }: Patch) => api<Task>(`/api/tasks/${id}`, { method: "PATCH", body: b }),
    // Optimistic: every list (Tasks views and the calendar) reflects the change at once.
    onMutate: async ({ id, completed, ...b }: Patch) => {
      await qc.cancelQueries({ queryKey: ["tasks"] });
      const snapshot = qc.getQueriesData<Task[]>({ queryKey: ["tasks"] });
      qc.setQueriesData<Task[]>({ queryKey: ["tasks"] }, (list) =>
        list?.map((t) =>
          t.id === id
            ? { ...t, ...b, ...(completed === undefined ? {} : { completedAt: completed ? new Date().toISOString() : null }) }
            : t,
        ),
      );
      return { snapshot };
    },
    onError: (_e, _v, ctx) => ctx?.snapshot.forEach(([key, data]) => qc.setQueryData(key, data)),
    onSettled: done,
  });
  const remove = useMutation({ mutationFn: (id: string) => api(`/api/tasks/${id}`, { method: "DELETE" }), onSuccess: done });
  return { create, update, remove };
}

export function TasksPanel() {
  const [view, setView] = useState<View>("today");
  const today = todayFn();
  const q = useQuery({ queryKey: ["tasks", view, today], queryFn: () => api<Task[]>(`/api/tasks?view=${view}&today=${today}`) });
  const { create, update, remove } = useTaskMutations();
  const [title, setTitle] = useState("");
  const [due, setDue] = useState("");
  const [notes, setNotes] = useState("");
  const [showMore, setShowMore] = useState(false);

  return (
    <div className="tasks-panel">
      <form
        className="add-form"
        onSubmit={(e) => {
          e.preventDefault();
          if (!title.trim()) return;
          create.mutate(
            { title, dueDate: due || (view === "today" ? null : null), notes },
            {
              onSuccess: () => {
                setTitle("");
                setNotes("");
                setDue("");
              },
            },
          );
        }}
      >
        <label className="sr-only" htmlFor="new-task">
          New task
        </label>
        <div className="add-row">
          <input id="new-task" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Add a task…" maxLength={500} />
          <button type="submit" className="primary" disabled={!title.trim() || create.isPending}>
            Add
          </button>
        </div>
        <div className="add-row">
          <label className="inline-label">
            Due
            <input type="date" value={due} onChange={(e) => setDue(e.target.value)} aria-label="Due date (optional)" />
          </label>
          <button type="button" className="link" onClick={() => setShowMore((v) => !v)} aria-expanded={showMore}>
            {showMore ? "Hide notes" : "Add notes"}
          </button>
        </div>
        {showMore && <textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Notes (optional)" rows={2} aria-label="Task notes" />}
        {create.error && <p className="error">{(create.error as Error).message}</p>}
      </form>

      <div className="segmented" role="tablist" aria-label="Task views">
        {(["today", "upcoming", "completed"] as View[]).map((v) => (
          <button key={v} role="tab" type="button" aria-selected={view === v} onClick={() => setView(v)}>
            {v === "today" ? "Today" : v === "upcoming" ? "Upcoming" : "Completed"}
          </button>
        ))}
      </div>

      {q.isLoading && <p className="muted">Loading…</p>}
      {q.error && <p className="error">Couldn&rsquo;t load tasks. {(q.error as Error).message}</p>}
      {q.data && q.data.length === 0 && (
        <p className="empty">
          {view === "today" ? "Nothing due today. Add something small to start with." : view === "upcoming" ? "No upcoming tasks." : "Completed tasks will gather here."}
        </p>
      )}
      <ul className="task-list" aria-label={`${view} tasks`}>
        {q.data?.map((t) => (
          <TaskRow key={t.id} task={t} today={today} onToggle={() => update.mutate({ id: t.id, completed: !t.completedAt })} onSave={(b) => update.mutate({ id: t.id, ...b })} onDelete={() => remove.mutate(t.id)} />
        ))}
      </ul>
    </div>
  );
}

export function TaskRow({
  task,
  today,
  onToggle,
  onSave,
  onDelete,
}: {
  task: Task;
  today: string;
  onToggle: () => void;
  onSave: (b: Partial<Task>) => void;
  onDelete: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const overdue = task.dueDate && !task.completedAt && compareDays(task.dueDate, today) < 0;
  if (editing) {
    return (
      <li className="task editing">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            onSave({ title: String(f.get("title")), notes: String(f.get("notes") ?? ""), dueDate: (f.get("due") as string) || null });
            setEditing(false);
          }}
        >
          <label>
            Title
            <input name="title" defaultValue={task.title} required maxLength={500} autoFocus />
          </label>
          <label>
            Due date
            <input name="due" type="date" defaultValue={task.dueDate ?? ""} />
          </label>
          <label>
            Notes
            <textarea name="notes" defaultValue={task.notes} rows={3} />
          </label>
          <div className="button-row">
            <button type="submit" className="primary">
              Save
            </button>
            <button type="button" onClick={() => setEditing(false)}>
              Cancel
            </button>
          </div>
        </form>
      </li>
    );
  }
  return (
    <li className="task" data-done={task.completedAt ? "true" : "false"}>
      <input type="checkbox" checked={Boolean(task.completedAt)} onChange={onToggle} aria-label={task.completedAt ? `Reopen “${task.title}”` : `Complete “${task.title}”`} />
      <div className="task-main">
        <span className="task-title">{task.title}</span>
        {task.notes && <span className="task-notes">{task.notes}</span>}
        {task.dueDate && (
          <span className="chip" data-overdue={overdue ? "true" : "false"}>
            {task.dueDate === today ? "Today" : formatDayShort(task.dueDate)}
          </span>
        )}
      </div>
      <button type="button" className="icon-button" onClick={() => setEditing(true)} aria-label={`Edit “${task.title}”`}>
        <IconEdit />
      </button>
      <button type="button" className="icon-button" onClick={onDelete} aria-label={`Delete “${task.title}”`}>
        <IconTrash />
      </button>
    </li>
  );
}
