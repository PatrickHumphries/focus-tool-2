"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ComponentType, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { RoomScene } from "@/components/room/RoomScene";
import type { Hotspot } from "@/components/room/engine";
import { activitiesFor, POSES, type ActivityId } from "@/art/character/poses";
import { api } from "@/lib/api";
import type { RoomState } from "@/lib/room";
import { formatClock, phaseLabel } from "@/lib/timer";
import { authClient } from "@/lib/auth-client";
import { useTimer, type TimerResponse } from "@/hooks/useTimer";
import { broadcast, useCrossTabSync } from "@/hooks/sync";
import { FocusPanel } from "@/components/panels/FocusPanel";
import { TasksPanel } from "@/components/panels/TasksPanel";
import { NotebookPanel } from "@/components/panels/NotebookPanel";
import { CalendarPanel } from "@/components/panels/CalendarPanel";
import { CustomizePanel } from "@/components/panels/CustomizePanel";
import { HabitsPanel } from "@/components/panels/HabitsPanel";
import { HistoryPanel } from "@/components/panels/HistoryPanel";
import {
  IconCalendar,
  IconClose,
  IconCustomize,
  IconExpand,
  IconFocus,
  IconHistory,
  IconLeaf,
  IconLogout,
  IconMore,
  IconNotebook,
  IconTasks,
} from "./icons";

export type PanelId = "focus" | "tasks" | "notebook" | "calendar" | "customize" | "habits" | "history";

const PRIMARY: { id: PanelId; label: string; Icon: ComponentType }[] = [
  { id: "focus", label: "Focus", Icon: IconFocus },
  { id: "tasks", label: "Tasks", Icon: IconTasks },
  { id: "notebook", label: "Notebook", Icon: IconNotebook },
  { id: "calendar", label: "Calendar", Icon: IconCalendar },
  { id: "customize", label: "Customize", Icon: IconCustomize },
];

const CAPTIONS: Record<ActivityId, string> = {
  type: "Typing at the desk",
  write: "Writing in a notebook",
  read: "Reading a book",
  sleep: "Sleeping",
  relax: "Relaxing on the bed",
};

const TITLES: Record<PanelId, string> = {
  focus: "Focus",
  tasks: "Tasks",
  notebook: "Notebook",
  calendar: "Calendar",
  customize: "Customize",
  habits: "Habits",
  history: "Session history",
};

type Props = {
  user: { name: string; email: string };
  initialRoom: RoomState;
  initialTimer: TimerResponse;
  initialPanel?: PanelId | null;
  calendarNotice?: string | null;
};

export function Workspace({ user, initialRoom, initialTimer, initialPanel, calendarNotice }: Props) {
  useCrossTabSync();
  const qc = useQueryClient();
  const [panel, setPanel] = useState<PanelId | null>(initialPanel ?? null);
  const [mounted, setMounted] = useState<Set<PanelId>>(() => new Set(initialPanel ? [initialPanel] : []));
  const [menu, setMenu] = useState<{ spot: Hotspot; x: number; y: number; opener?: HTMLElement } | null>(null);
  const [moreOpen, setMoreOpen] = useState(false);
  const [roomOnly, setRoomOnly] = useState(false);
  const panelRef = useRef<HTMLElement>(null);
  const lastToolbarButton = useRef<HTMLElement | null>(null);

  const room = useQuery({
    queryKey: ["room"],
    queryFn: () => api<RoomState>("/api/room"),
    initialData: initialRoom,
    staleTime: 60_000,
  });
  const roomState = room.data ?? initialRoom;

  const saveRoom = useMutation({
    mutationFn: (patch: Partial<RoomState>) => api<RoomState>("/api/room", { method: "PUT", body: patch }),
    onMutate: async (patch) => {
      await qc.cancelQueries({ queryKey: ["room"] });
      const prev = qc.getQueryData<RoomState>(["room"]);
      if (prev) {
        qc.setQueryData<RoomState>(["room"], {
          appearance: { ...prev.appearance, ...(patch.appearance ?? {}) },
          room: { ...prev.room, ...(patch.room ?? {}) },
          activity: patch.activity ?? prev.activity,
        });
      }
      return { prev };
    },
    onError: (_e, _p, ctx) => {
      if (ctx?.prev) qc.setQueryData(["room"], ctx.prev);
    },
    onSuccess: (data) => {
      qc.setQueryData(["room"], data);
      broadcast([["room"]]);
    },
  });
  const updateRoom = useCallback((patch: Partial<RoomState>) => saveRoom.mutate(patch), [saveRoom]);

  const timer = useTimer(initialTimer);

  const openPanel = useCallback((id: PanelId | null, from?: HTMLElement | null) => {
    if (from) lastToolbarButton.current = from;
    setPanel((cur) => (cur === id ? null : id));
    if (id) setMounted((m) => (m.has(id) ? m : new Set(m).add(id)));
    setMoreOpen(false);
  }, []);

  // Move focus into a newly opened panel; restore it to the toolbar on close.
  useEffect(() => {
    if (panel) panelRef.current?.querySelector<HTMLElement>(`[data-panel="${panel}"] h2`)?.focus();
    else lastToolbarButton.current?.focus?.();
  }, [panel]);

  const chooseActivity = (a: ActivityId) => {
    updateRoom({ activity: a });
    const opener = menu?.opener;
    setMenu(null);
    opener?.focus();
  };

  const exitRoomOnly = () => {
    setRoomOnly(false);
    if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
  };

  // Escape closes the innermost layer.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (menu) {
        menu.opener?.focus();
        setMenu(null);
      } else if (moreOpen) setMoreOpen(false);
      else if (roomOnly) exitRoomOnly();
      else if (panel) setPanel(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const enterRoomOnly = async () => {
    setMoreOpen(false);
    setPanel(null);
    setRoomOnly(true);
    try {
      await document.documentElement.requestFullscreen?.();
    } catch {
      /* fullscreen is optional */
    }
  };
  useEffect(() => {
    const onFs = () => {
      if (!document.fullscreenElement) setRoomOnly(false);
    };
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, []);

  // Keep the remaining time in the tab title while a session runs.
  const t = timer.timer;
  useEffect(() => {
    if (t && t.status !== "idle") document.title = `${formatClock(timer.remaining)} · ${phaseLabel(t.phase)} — Lamplit`;
    else document.title = "Lamplit";
  }, [t, timer.remaining]);

  const sceneState = useMemo(() => ({ appearance: roomState.appearance, room: roomState.room, activity: roomState.activity }), [roomState]);

  const signOut = async () => {
    await authClient.signOut();
    window.location.replace("/");
  };

  const timerVisible = t && t.status !== "idle";

  // On wide screens the toolbar floats over the floor; keep the furniture clear of it.
  const [wide, setWide] = useState(true);
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 761px)");
    const on = () => setWide(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  const toolbarInset = wide && !roomOnly ? 92 : 0;

  return (
    <div className="workspace" data-panel={panel ?? ""} data-room-only={roomOnly ? "true" : "false"}>
      <a className="skip-link" href="#toolbar">
        Skip to tools
      </a>
      <main className="stage" aria-label="Your room">
        <RoomScene
          state={sceneState}
          insetBottom={toolbarInset}
          onHotspot={(spot, at, opener) => setMenu({ spot, x: at.x, y: at.y, opener })}
          hotspotLabels={{ desk: "Desk — choose an activity", bed: "Bed — choose an activity" }}
        />
        {timerVisible && (
          <button
            type="button"
            className="timer-pill"
            data-phase={t.phase}
            data-status={t.status}
            onClick={() => (roomOnly ? undefined : openPanel("focus"))}
            aria-label={`${phaseLabel(t.phase)}: ${formatClock(timer.remaining)} remaining${t.status === "paused" ? ", paused" : ""}. Open focus panel`}
          >
            <span className="timer-pill-phase">{t.status === "paused" ? "Paused" : phaseLabel(t.phase)}</span>
            <span className="timer-pill-clock" data-testid="timer-pill-clock">
              {formatClock(timer.remaining)}
            </span>
          </button>
        )}
        <p className="activity-caption" aria-live="polite">
          {CAPTIONS[roomState.activity]}
        </p>
        {roomOnly && (
          <button type="button" className="exit-room-only" onClick={exitRoomOnly}>
            <IconClose /> Back to workspace
          </button>
        )}
      </main>

      {menu && (
        <ActivityMenu
          spot={menu.spot}
          x={menu.x}
          y={menu.y}
          current={roomState.activity}
          onChoose={chooseActivity}
          onClose={() => {
            menu.opener?.focus();
            setMenu(null);
          }}
        />
      )}

      <aside ref={panelRef} className="panel-host" hidden={!panel} aria-label={panel ? TITLES[panel] : undefined}>
        {[...mounted].map((id) => (
          <section key={id} className="panel" data-panel={id} hidden={panel !== id} aria-labelledby={`panel-title-${id}`}>
            <header className="panel-header">
              <h2 id={`panel-title-${id}`} tabIndex={-1}>
                {TITLES[id]}
              </h2>
              <button type="button" className="icon-button" onClick={() => setPanel(null)} aria-label={`Close ${TITLES[id]}`}>
                <IconClose />
              </button>
            </header>
            <div className="panel-body">
              <PanelContent id={id} timer={timer} roomState={roomState} updateRoom={updateRoom} calendarNotice={calendarNotice} />
            </div>
          </section>
        ))}
      </aside>

      <nav id="toolbar" className="toolbar" aria-label="Tools" hidden={roomOnly}>
        {PRIMARY.map(({ id, label, Icon }) => (
          <button
            key={id}
            type="button"
            className="tool"
            aria-pressed={panel === id}
            data-tool={id}
            onClick={(e) => openPanel(id, e.currentTarget)}
          >
            <Icon />
            <span>{label}</span>
          </button>
        ))}
        <div className="more">
          <button type="button" className="tool" aria-haspopup="menu" aria-expanded={moreOpen} onClick={() => setMoreOpen((v) => !v)}>
            <IconMore />
            <span>More</span>
          </button>
          {moreOpen && (
            <MoreMenu
              onClose={() => setMoreOpen(false)}
              items={[
                { label: "Habits", Icon: IconLeaf, onSelect: () => openPanel("habits") },
                { label: "Session history", Icon: IconHistory, onSelect: () => openPanel("history") },
                { label: "Room view", Icon: IconExpand, onSelect: enterRoomOnly },
                { label: `Sign out (${user.name || user.email})`, Icon: IconLogout, onSelect: signOut },
              ]}
            />
          )}
        </div>
      </nav>
    </div>
  );
}

function PanelContent({
  id,
  timer,
  roomState,
  updateRoom,
  calendarNotice,
}: {
  id: PanelId;
  timer: ReturnType<typeof useTimer>;
  roomState: RoomState;
  updateRoom: (p: Partial<RoomState>) => void;
  calendarNotice?: string | null;
}): ReactNode {
  switch (id) {
    case "focus":
      return <FocusPanel timer={timer} />;
    case "tasks":
      return <TasksPanel />;
    case "notebook":
      return <NotebookPanel />;
    case "calendar":
      return <CalendarPanel notice={calendarNotice} />;
    case "customize":
      return <CustomizePanel state={roomState} update={updateRoom} />;
    case "habits":
      return <HabitsPanel />;
    case "history":
      return <HistoryPanel />;
  }
}

function ActivityMenu({
  spot,
  x,
  y,
  current,
  onChoose,
  onClose,
}: {
  spot: Hotspot;
  x: number;
  y: number;
  current: ActivityId;
  onChoose: (a: ActivityId) => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const options = activitiesFor(spot);
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  });
  // Focus the current choice once, when the menu opens (not on every re-render).
  useEffect(() => {
    const el = ref.current;
    (el?.querySelector<HTMLElement>("[aria-checked=true]") ?? el?.querySelector<HTMLElement>("[role=menuitemradio]"))?.focus();
    const onDown = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) closeRef.current();
    };
    const id = window.setTimeout(() => window.addEventListener("pointerdown", onDown), 0);
    return () => {
      window.clearTimeout(id);
      window.removeEventListener("pointerdown", onDown);
    };
  }, []);
  const onKeyDown = (e: React.KeyboardEvent) => {
    const items = [...(ref.current?.querySelectorAll<HTMLElement>("[role=menuitemradio]") ?? [])];
    const i = items.indexOf(document.activeElement as HTMLElement);
    if (e.key === "ArrowDown" || e.key === "ArrowRight") {
      e.preventDefault();
      items[(i + 1) % items.length]?.focus();
    } else if (e.key === "ArrowUp" || e.key === "ArrowLeft") {
      e.preventDefault();
      items[(i - 1 + items.length) % items.length]?.focus();
    } else if (e.key === "Tab") onClose();
  };
  // Keep the menu on screen.
  const left = Math.min(Math.max(12, x - 90), (typeof window !== "undefined" ? window.innerWidth : 800) - 200);
  const top = Math.min(Math.max(12, y - 20), (typeof window !== "undefined" ? window.innerHeight : 600) - 60 * options.length - 60);
  return (
    <div ref={ref} className="activity-menu" role="menu" aria-label={spot === "desk" ? "Desk activities" : "Bed activities"} style={{ left, top }} onKeyDown={onKeyDown}>
      <p className="activity-menu-title" aria-hidden="true">
        {spot === "desk" ? "At the desk" : "On the bed"}
      </p>
      {options.map((a) => (
        <button key={a} type="button" role="menuitemradio" aria-checked={current === a} data-activity={a} onClick={() => onChoose(a)}>
          {POSES[a].label}
        </button>
      ))}
    </div>
  );
}

function MoreMenu({ items, onClose }: { items: { label: string; Icon: ComponentType; onSelect: () => void }[]; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  });
  useEffect(() => {
    ref.current?.querySelector<HTMLElement>("[role=menuitem]")?.focus();
    const onDown = (e: PointerEvent) => {
      if (ref.current && !ref.current.parentElement?.contains(e.target as Node)) closeRef.current();
    };
    window.addEventListener("pointerdown", onDown);
    return () => window.removeEventListener("pointerdown", onDown);
  }, []);
  return (
    <div
      ref={ref}
      className="more-menu"
      role="menu"
      onKeyDown={(e) => {
        const els = [...(ref.current?.querySelectorAll<HTMLElement>("[role=menuitem]") ?? [])];
        const i = els.indexOf(document.activeElement as HTMLElement);
        if (e.key === "ArrowDown") {
          e.preventDefault();
          els[(i + 1) % els.length]?.focus();
        } else if (e.key === "ArrowUp") {
          e.preventDefault();
          els[(i - 1 + els.length) % els.length]?.focus();
        } else if (e.key === "Tab") onClose();
      }}
    >
      {items.map(({ label, Icon, onSelect }) => (
        <button key={label} type="button" role="menuitem" onClick={onSelect}>
          <Icon />
          {label}
        </button>
      ))}
    </div>
  );
}
