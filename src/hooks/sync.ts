"use client";

import { useEffect } from "react";
import { useQueryClient, type QueryKey } from "@tanstack/react-query";

/** Tell other open tabs that some data changed so they refetch it. */
const CHANNEL = "lamplit-sync";
let channel: BroadcastChannel | null = null;
function getChannel() {
  if (typeof window === "undefined" || typeof BroadcastChannel === "undefined") return null;
  channel ??= new BroadcastChannel(CHANNEL);
  return channel;
}

export function broadcast(keys: QueryKey[]) {
  getChannel()?.postMessage({ keys });
}

export function useCrossTabSync() {
  const qc = useQueryClient();
  useEffect(() => {
    const ch = getChannel();
    const onMsg = (e: MessageEvent<{ keys: QueryKey[] }>) => {
      for (const k of e.data.keys ?? []) qc.invalidateQueries({ queryKey: k });
    };
    ch?.addEventListener("message", onMsg);
    const onVisible = () => {
      if (!document.hidden) qc.invalidateQueries({ queryKey: ["timer"] });
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      ch?.removeEventListener("message", onMsg);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [qc]);
}
