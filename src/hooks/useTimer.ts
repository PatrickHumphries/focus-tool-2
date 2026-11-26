"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { remainingMs, type TimerAction, type TimerSettings, type TimerSnapshot } from "@/lib/timer";
import { broadcast } from "./sync";

export type TimerResponse = { timer: TimerSnapshot; serverNow: string; recorded: number };

/** Re-render on an interval, but only while needed. */
function useNow(active: boolean, every = 250) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const id = window.setInterval(() => setNow(Date.now()), every);
    return () => window.clearInterval(id);
  }, [active, every]);
  return now;
}

export function useTimer(initial?: TimerResponse) {
  const qc = useQueryClient();
  // serverNow - clientNow, to correct for a skewed local clock
  const [offset, setOffset] = useState(() => (initial ? Date.parse(initial.serverNow) - Date.now() : 0));
  const q = useQuery({
    queryKey: ["timer"],
    queryFn: async () => {
      const r = await api<TimerResponse>("/api/timer");
      setOffset(Date.parse(r.serverNow) - Date.now());
      return r;
    },
    initialData: initial,
    refetchInterval: 30_000,
  });
  const timer = q.data?.timer;
  const running = timer?.status === "running";
  const now = useNow(running) + offset;
  const remaining = timer ? remainingMs(timer, now) : 0;

  const onResult = (r: TimerResponse) => {
    setOffset(Date.parse(r.serverNow) - Date.now());
    qc.setQueryData(["timer"], r);
    if (r.recorded) qc.invalidateQueries({ queryKey: ["sessions"] });
    broadcast([["timer"], ["sessions"]]);
  };

  const action = useMutation({
    mutationFn: (a: TimerAction["type"]) => api<TimerResponse>("/api/timer", { body: { action: a } }),
    onSuccess: onResult,
    onError: () => qc.invalidateQueries({ queryKey: ["timer"] }),
  });

  const settings = useMutation({
    mutationFn: (s: Partial<TimerSettings>) => api<TimerResponse>("/api/timer/settings", { method: "PUT", body: s }),
    onSuccess: onResult,
  });

  // When the clock runs out, ask the server to reconcile. The server records the
  // session exactly once even if several tabs (or a reload) all ask at once.
  const asked = useRef<string | null>(null);
  useEffect(() => {
    if (!timer || timer.status !== "running" || remaining > 0 || !timer.runId) return;
    if (asked.current === timer.runId) return;
    asked.current = timer.runId;
    action.mutate("complete");
  }, [timer, remaining, action]);

  return useMemo(
    () => ({ timer, remaining, loading: q.isLoading, act: action.mutate, pending: action.isPending, error: action.error, saveSettings: settings.mutate }),
    [timer, remaining, q.isLoading, action.mutate, action.isPending, action.error, settings.mutate],
  );
}
