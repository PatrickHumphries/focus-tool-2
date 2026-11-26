"use client";

import { useEffect, useRef, useState } from "react";
import { APPEARANCE_OPTIONS as A, type Appearance } from "@/art/character/appearance";
import { renderCharacter } from "@/art/character/render";
import { ACTIVITIES, POSES, type ActivityId } from "@/art/character/poses";
import { ROOM_OPTIONS as R, type RoomChoices, type RoomState } from "@/lib/room";

type Opt = { id: string; label: string; ramp?: string[]; colors?: Record<string, string> };

/**
 * Live preview drawn by the exact renderer the room uses (same layers, anchors
 * and frames), cycling through the selected activity's animation.
 */
function CharacterPreview({ appearance, activity, lampOn }: { appearance: Appearance; activity: ActivityId; lampOn: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const def = POSES[activity];
    const cv = ref.current;
    if (!cv) return;
    cv.width = def.bounds.w;
    cv.height = def.bounds.h;
    const ctx = cv.getContext("2d")!;
    let frame = 0;
    let timer = 0;
    const draw = () => {
      const f = renderCharacter(appearance, activity, frame, { lampOn });
      ctx.clearRect(0, 0, cv.width, cv.height);
      ctx.putImageData(new ImageData(new Uint8ClampedArray(f.canvas.data), f.canvas.w, f.canvas.h), 0, 0);
      const dur = def.frames[frame % def.frames.length].dur;
      frame = (frame + 1) % def.frames.length;
      timer = window.setTimeout(draw, dur);
    };
    draw();
    return () => window.clearTimeout(timer);
  }, [appearance, activity, lampOn]);
  return <canvas ref={ref} className="character-preview" role="img" aria-label={`Preview: your character, ${POSES[activity].label.toLowerCase()}`} />;
}

function Choice<T extends string>({
  legend,
  name,
  options,
  value,
  onChange,
  swatch,
}: {
  legend: string;
  name: string;
  options: Opt[];
  value: T;
  onChange: (v: T) => void;
  swatch?: boolean;
}) {
  return (
    <fieldset className={`choice ${swatch ? "swatches" : "chips"}`}>
      <legend>{legend}</legend>
      <div className="choice-options">
        {options.map((o) => {
          const color = o.ramp?.[2] ?? o.colors?.mid;
          return (
            <label key={o.id} className="choice-option" title={o.label}>
              <input type="radio" name={name} value={o.id} checked={value === o.id} onChange={() => onChange(o.id as T)} />
              {swatch && color ? (
                <span className="swatch" style={{ background: color }} aria-hidden="true" />
              ) : null}
              <span className={swatch ? "sr-only" : undefined}>{o.label}</span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="toggle">
      <input type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span className="toggle-track" aria-hidden="true" />
      {label}
    </label>
  );
}

export function CustomizePanel({ state, update }: { state: RoomState; update: (p: Partial<RoomState>) => void }) {
  const [tab, setTab] = useState<"character" | "room">("character");
  const [previewActivity, setPreviewActivity] = useState<ActivityId>(state.activity);
  const a = state.appearance;
  const r = state.room;
  const setA = (p: Partial<Appearance>) => update({ appearance: { ...a, ...p } });
  const setR = (p: Partial<RoomChoices>) => update({ room: { ...r, ...p } });

  return (
    <div className="customize">
      <div className="segmented" role="tablist" aria-label="Customize">
        <button type="button" role="tab" aria-selected={tab === "character"} onClick={() => setTab("character")}>
          Character
        </button>
        <button type="button" role="tab" aria-selected={tab === "room"} onClick={() => setTab("room")}>
          Room
        </button>
      </div>

      {tab === "character" ? (
        <div className="customize-body">
          <div className="preview-card">
            <CharacterPreview appearance={a} activity={previewActivity} lampOn={r.lamp} />
            <label className="inline-label">
              Preview
              <select value={previewActivity} onChange={(e) => setPreviewActivity(e.target.value as ActivityId)}>
                {ACTIVITIES.map((id) => (
                  <option key={id} value={id}>
                    {POSES[id].label}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <Choice legend="Skin tone" name="skin" options={A.skin} value={a.skin} onChange={(v) => setA({ skin: v })} swatch />
          <Choice legend="Hairstyle" name="hairStyle" options={A.hairStyle} value={a.hairStyle} onChange={(v) => setA({ hairStyle: v })} />
          <Choice legend="Hair color" name="hairColor" options={A.hairColor} value={a.hairColor} onChange={(v) => setA({ hairColor: v })} swatch />
          <Choice legend="Facial hair" name="facialHair" options={A.facialHair} value={a.facialHair} onChange={(v) => setA({ facialHair: v })} />
          <Choice legend="Top" name="top" options={A.top} value={a.top} onChange={(v) => setA({ top: v })} />
          <Choice legend="Top color" name="topColor" options={A.topColor} value={a.topColor} onChange={(v) => setA({ topColor: v })} swatch />
          <Choice legend="Bottoms" name="bottom" options={A.bottom} value={a.bottom} onChange={(v) => setA({ bottom: v })} />
          <Choice legend="Bottoms color" name="bottomColor" options={A.bottomColor} value={a.bottomColor} onChange={(v) => setA({ bottomColor: v })} swatch />
          <fieldset className="choice">
            <legend>Accessories</legend>
            <Toggle label="Cap" checked={a.cap} onChange={(v) => setA({ cap: v })} />
            {a.cap && <Choice legend="Cap color" name="capColor" options={A.capColor} value={a.capColor} onChange={(v) => setA({ capColor: v })} swatch />}
            <Toggle label="Headphones" checked={a.headphones} onChange={(v) => setA({ headphones: v })} />
            {a.headphones && (
              <Choice legend="Headphones color" name="headphonesColor" options={A.headphonesColor} value={a.headphonesColor} onChange={(v) => setA({ headphonesColor: v })} swatch />
            )}
            <Choice legend="Glasses" name="glasses" options={A.glasses} value={a.glasses} onChange={(v) => setA({ glasses: v })} />
          </fieldset>
        </div>
      ) : (
        <div className="customize-body">
          <fieldset className="choice">
            <legend>Lights</legend>
            <Toggle label="Desk lamp" checked={r.lamp} onChange={(v) => setR({ lamp: v })} />
            <Toggle label="String lights" checked={r.stringLights} onChange={(v) => setR({ stringLights: v })} />
          </fieldset>
          <Choice legend="Window" name="window" options={R.window} value={r.window} onChange={(v) => setR({ window: v })} />
          <Choice legend="Bedding" name="bedding" options={R.bedding} value={r.bedding} onChange={(v) => setR({ bedding: v })} />
          <Choice legend="Desk finish" name="desk" options={R.desk} value={r.desk} onChange={(v) => setR({ desk: v })} />
          <Choice legend="Wall prints" name="prints" options={R.prints} value={r.prints} onChange={(v) => setR({ prints: v })} />
        </div>
      )}
    </div>
  );
}
