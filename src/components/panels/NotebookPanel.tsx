"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { broadcast } from "@/hooks/sync";
import { IconPlus, IconTrash } from "@/components/workspace/icons";

type Note = { id: string; title: string; body: string; updatedAt: string };
type SaveStatus = "saved" | "dirty" | "saving" | "error";
type Draft = { title: string; body: string; status: SaveStatus; error?: string };

const BACKUP = (id: string) => `lamplit-note-backup:${id}`;
const SAVE_DELAY = 700;

function readBackup(id: string): { title: string; body: string } | null {
  try {
    const raw = localStorage.getItem(BACKUP(id));
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}
function writeBackup(id: string, d: { title: string; body: string } | null) {
  try {
    if (d) localStorage.setItem(BACKUP(id), JSON.stringify(d));
    else localStorage.removeItem(BACKUP(id));
  } catch {
    /* storage unavailable: drafts still live in memory */
  }
}

/**
 * Notes autosave shortly after typing stops. Unsaved drafts live in memory per
 * note (and in localStorage as a backup), so switching notes or panels never
 * loses text, and a failed save stays visible with a retry.
 */
export function NotebookPanel() {
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const timers = useRef<Record<string, number>>({});
  const draftsRef = useRef(drafts);
  useEffect(() => {
    draftsRef.current = drafts;
  }, [drafts]);

  const notesQ = useQuery({ queryKey: ["notes", search], queryFn: () => api<Note[]>(`/api/notes${search ? `?q=${encodeURIComponent(search)}` : ""}`) });
  const allQ = useQuery({ queryKey: ["notes", ""], queryFn: () => api<Note[]>("/api/notes"), enabled: Boolean(search) });
  const notes = useMemo(() => notesQ.data ?? [], [notesQ.data]);
  const current = useMemo(
    () => [...notes, ...(allQ.data ?? [])].find((n) => n.id === selected) ?? null,
    [notes, allQ.data, selected],
  );

  // Pick the most recent note on first load.
  useEffect(() => {
    if (!selected && !search && notes.length) setSelected(notes[0].id);
  }, [notes, selected, search]);

  // Restore a local backup that is newer than what the server has (e.g. after a failed save + reload).
  useEffect(() => {
    if (!current || drafts[current.id]) return;
    const b = readBackup(current.id);
    if (b && (b.title !== current.title || b.body !== current.body)) {
      setDrafts((d) => ({ ...d, [current.id]: { ...b, status: "dirty" } }));
      scheduleSave(current.id, 50);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current]);

  const save = useCallback(
    async (id: string) => {
      const d = draftsRef.current[id];
      if (!d || d.status === "saved") return;
      setDrafts((all) => ({ ...all, [id]: { ...all[id], status: "saving", error: undefined } }));
      try {
        const saved = await api<Note>(`/api/notes/${id}`, { method: "PATCH", body: { title: d.title, body: d.body } });
        setDrafts((all) => {
          const latest = all[id];
          // If the user kept typing while we saved, stay dirty and save again.
          if (latest && (latest.title !== d.title || latest.body !== d.body)) return all;
          writeBackup(id, null);
          return { ...all, [id]: { title: saved.title, body: saved.body, status: "saved" } };
        });
        qc.setQueriesData<Note[]>({ queryKey: ["notes"] }, (list) => list?.map((n) => (n.id === id ? saved : n)));
        broadcast([["notes"]]);
        const latest = draftsRef.current[id];
        if (latest && (latest.title !== d.title || latest.body !== d.body)) scheduleSave(id, 200);
      } catch (e) {
        setDrafts((all) => ({ ...all, [id]: { ...all[id], status: "error", error: (e as Error).message } }));
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [qc],
  );

  const scheduleSave = useCallback(
    (id: string, delay = SAVE_DELAY) => {
      window.clearTimeout(timers.current[id]);
      timers.current[id] = window.setTimeout(() => save(id), delay);
    },
    [save],
  );

  const flush = useCallback(
    (id: string | null) => {
      if (!id) return;
      const d = draftsRef.current[id];
      if (d && (d.status === "dirty" || d.status === "error")) {
        window.clearTimeout(timers.current[id]);
        void save(id);
      }
    },
    [save],
  );

  // Save anything pending if the page is being hidden or closed.
  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === "hidden") Object.keys(draftsRef.current).forEach((id) => flush(id));
    };
    document.addEventListener("visibilitychange", onHide);
    return () => document.removeEventListener("visibilitychange", onHide);
  }, [flush]);

  const edit = (patch: Partial<Pick<Draft, "title" | "body">>) => {
    if (!current) return;
    setDrafts((all) => {
      const base = all[current.id] ?? { title: current.title, body: current.body, status: "saved" as SaveStatus };
      const next = { ...base, ...patch, status: "dirty" as SaveStatus, error: undefined };
      writeBackup(current.id, { title: next.title, body: next.body });
      return { ...all, [current.id]: next };
    });
    scheduleSave(current.id);
  };

  const create = useMutation({
    mutationFn: () => api<Note>("/api/notes", { body: { title: "Untitled note", body: "" } }),
    onSuccess: (n) => {
      flush(selected);
      qc.setQueriesData<Note[]>({ queryKey: ["notes"] }, (list) => (list ? [n, ...list] : [n]));
      setSearch("");
      setSelected(n.id);
      broadcast([["notes"]]);
    },
  });
  const remove = useMutation({
    mutationFn: (id: string) => api(`/api/notes/${id}`, { method: "DELETE" }),
    onSuccess: (_r, id) => {
      writeBackup(id, null);
      setDrafts((all) => {
        const next = { ...all };
        delete next[id];
        return next;
      });
      qc.setQueriesData<Note[]>({ queryKey: ["notes"] }, (list) => list?.filter((n) => n.id !== id));
      setSelected(null);
      broadcast([["notes"]]);
    },
  });
  const [confirmDelete, setConfirmDelete] = useState(false);

  const draft = current ? drafts[current.id] : undefined;
  const title = draft?.title ?? current?.title ?? "";
  const body = draft?.body ?? current?.body ?? "";
  const status: SaveStatus = draft?.status ?? "saved";
  const failing = Object.entries(drafts).filter(([, d]) => d.status === "error");

  return (
    <div className="notebook">
      <div className="notebook-top">
        <label className="sr-only" htmlFor="note-search">
          Search notes
        </label>
        <input id="note-search" type="search" placeholder="Search notes" value={search} onChange={(e) => setSearch(e.target.value)} />
        <button type="button" className="primary icon-text" onClick={() => create.mutate()} disabled={create.isPending}>
          <IconPlus /> New
        </button>
      </div>

      {failing.length > 0 && (
        <div className="banner error" role="alert">
          <span>
            Couldn&rsquo;t save {failing.length === 1 ? "a note" : `${failing.length} notes`}. Your text is safe here.
          </span>
          <button type="button" onClick={() => failing.forEach(([id]) => void save(id))}>
            Retry
          </button>
        </div>
      )}

      <div className="notebook-cols">
        <ul className="note-list" aria-label="Notes">
          {notesQ.isLoading && <li className="muted">Loading…</li>}
          {!notesQ.isLoading && notes.length === 0 && <li className="empty">{search ? "No notes match." : "No notes yet."}</li>}
          {notes.map((n) => {
            const d = drafts[n.id];
            return (
              <li key={n.id}>
                <button
                  type="button"
                  aria-current={n.id === selected ? "true" : undefined}
                  onClick={() => {
                    flush(selected);
                    setSelected(n.id);
                    setConfirmDelete(false);
                  }}
                >
                  <span className="note-title">{(d?.title ?? n.title) || "Untitled note"}</span>
                  <span className="note-snippet">{(d?.body ?? n.body).slice(0, 60) || "Empty"}</span>
                  {d && d.status !== "saved" && <span className="dot" aria-label="Unsaved changes" />}
                </button>
              </li>
            );
          })}
        </ul>

        {current ? (
          <div className="note-editor">
            <label className="sr-only" htmlFor="note-title">
              Note title
            </label>
            <input id="note-title" className="note-title-input" value={title} onChange={(e) => edit({ title: e.target.value })} placeholder="Title" maxLength={300} />
            <label className="sr-only" htmlFor="note-body">
              Note text
            </label>
            <textarea id="note-body" value={body} onChange={(e) => edit({ body: e.target.value })} placeholder="Write freely…" />
            <div className="note-footer">
              <span className="save-state" data-state={status} role="status" aria-live="polite">
                {status === "saved" && "Saved"}
                {status === "dirty" && "Unsaved changes…"}
                {status === "saving" && "Saving…"}
                {status === "error" && (
                  <>
                    Couldn&rsquo;t save.{" "}
                    <button type="button" className="link" onClick={() => current && save(current.id)}>
                      Retry
                    </button>
                  </>
                )}
              </span>
              {confirmDelete ? (
                <span className="confirm">
                  Delete this note?
                  <button type="button" className="danger" onClick={() => remove.mutate(current.id)}>
                    Delete
                  </button>
                  <button type="button" onClick={() => setConfirmDelete(false)}>
                    Keep
                  </button>
                </span>
              ) : (
                <button type="button" className="icon-button" onClick={() => setConfirmDelete(true)} aria-label="Delete note">
                  <IconTrash />
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="note-editor empty-editor">
            <p className="empty">Pick a note, or start a new one.</p>
          </div>
        )}
      </div>
    </div>
  );
}
