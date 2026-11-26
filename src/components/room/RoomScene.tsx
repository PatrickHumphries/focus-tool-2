"use client";

import { useEffect, useRef, useState } from "react";
import scene from "@/art/data/scene.json";
import type { Hotspot, Layout, RoomEngine, SceneState } from "./engine";

type Props = {
  state: SceneState;
  interactive?: boolean;
  onHotspot?: (spot: Hotspot, at: { x: number; y: number }, opener?: HTMLElement) => void;
  /** Labels for keyboard-accessible HTML buttons placed over each hotspot. */
  hotspotLabels?: Partial<Record<Hotspot, string>>;
  className?: string;
  /** Pixels at the bottom kept clear of the room (the floor continues underneath). */
  insetBottom?: number;
};

/**
 * Hosts the Pixi bedroom. Pixi owns drawing, animation and pointer hit-testing;
 * this component overlays real <button>s on the same hotspots so the desk and
 * bed are reachable by keyboard, aligned using the engine's layout transform.
 */
export function RoomScene({ state, interactive = true, onHotspot, hotspotLabels, className, insetBottom = 0 }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const engine = useRef<RoomEngine | null>(null);
  const [layout, setLayout] = useState<Layout | null>(null);
  const [ready, setReady] = useState(false);
  const stateRef = useRef(state);
  const hotspotRef = useRef(onHotspot);

  useEffect(() => {
    stateRef.current = state;
    hotspotRef.current = onHotspot;
  });

  useEffect(() => {
    let cancelled = false;
    let instance: RoomEngine | null = null;
    (async () => {
      const { RoomEngine } = await import("./engine");
      if (cancelled || !host.current) return;
      instance = new RoomEngine(host.current, stateRef.current);
      instance.interactive = interactive;
      instance.onLayout = (l) => setLayout(l);
      instance.onHotspot = (spot, at) => hotspotRef.current?.(spot, at);
      engine.current = instance;
      await instance.init();
      if (!cancelled) {
        setReady(true);
        (window as unknown as { __lamplitRoom?: RoomEngine }).__lamplitRoom = instance;
      }
    })().catch((e) => console.error("Room failed to start", e));
    return () => {
      cancelled = true;
      instance?.destroy();
      engine.current = null;
    };
  }, [interactive]);

  useEffect(() => {
    engine.current?.setState(state);
  }, [state]);

  useEffect(() => {
    engine.current?.setInsetBottom(insetBottom);
  }, [insetBottom, ready]);

  // Keyboard focus on a hotspot button highlights the furniture in the scene.
  const [focused, setFocused] = useState<Hotspot | null>(null);
  useEffect(() => {
    engine.current?.setFocusHighlight(focused);
  }, [focused, ready]);

  return (
    <div className={`room-scene ${className ?? ""}`} data-ready={ready ? "true" : "false"} data-activity={state.activity}>
      <div ref={host} className="room-canvas" />
      {!ready && <div className="room-loading" aria-hidden="true" />}
      {interactive && layout && hotspotLabels &&
        (Object.entries(scene.hotspots) as [Hotspot, (typeof scene.hotspots)["desk"]][]).map(([id, r]) =>
          hotspotLabels[id] ? (
            <button
              key={id}
              type="button"
              className="hotspot-button"
              data-hotspot={id}
              aria-label={hotspotLabels[id]}
              aria-haspopup="menu"
              style={{
                left: layout.offsetX + r.x * layout.scale,
                top: layout.offsetY + r.y * layout.scale,
                width: r.w * layout.scale,
                height: r.h * layout.scale,
              }}
              onFocus={() => setFocused(id)}
              onBlur={() => setFocused(null)}
              onClick={(e) => {
                const b = e.currentTarget.getBoundingClientRect();
                // Pointer clicks land on the Pixi canvas; this path is keyboard (or AT) activation.
                onHotspot?.(id, { x: b.left + b.width / 2, y: b.top + b.height * 0.35 }, e.currentTarget);
              }}
            />
          ) : null,
        )}
    </div>
  );
}
