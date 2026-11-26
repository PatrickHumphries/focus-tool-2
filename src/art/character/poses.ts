import data from "../data/poses.json";
import type { Pt } from "../pixel";

export const ACTIVITIES = ["type", "write", "read", "sleep", "relax"] as const;
export type ActivityId = (typeof ACTIVITIES)[number];
export type Place = "desk" | "bed";

export type Limb = { elbow?: Pt; hand?: Pt; knee?: Pt; foot?: Pt };
export type Prop =
  | { kind: "keyboard"; x: number; y: number }
  | { kind: "notebook"; x: number; y: number; ink: number }
  | { kind: "book"; x: number; y: number; turn: number };

export type Skeleton = {
  neck: Pt;
  hip: Pt;
  shoulder: Pt;
  armFar: { elbow: Pt; hand: Pt };
  armNear: { elbow: Pt; hand: Pt };
  legFar: { knee: Pt; foot: Pt };
  legNear: { knee: Pt; foot: Pt };
  headOffset: Pt;
  prop?: Prop;
  breath?: number;
};

export type ActivityDef = {
  label: string;
  place: Place;
  screen: "code" | "wallpaper" | "off";
  footDir: "forward" | "up";
  /** Optional override for the near leg (e.g. a knee bent with the foot planted). */
  nearFootDir?: "forward" | "up";
  headRot: 0 | 90;
  /** Take the cap off for this activity and hang it at `hangAt` (scene px). */
  capOff?: { hangAt: Pt };
  eyes?: "closed";
  bounds: { x: number; y: number; w: number; h: number };
  base: Skeleton;
  frames: (Partial<Omit<Skeleton, "armFar" | "armNear" | "legFar" | "legNear" | "prop">> & {
    dur: number;
    armFar?: Partial<Skeleton["armFar"]>;
    armNear?: Partial<Skeleton["armNear"]>;
    legFar?: Partial<Skeleton["legFar"]>;
    legNear?: Partial<Skeleton["legNear"]>;
    prop?: Record<string, number>;
  })[];
};

export const POSES = data as unknown as Record<ActivityId, ActivityDef>;

export function isActivity(v: unknown): v is ActivityId {
  return typeof v === "string" && (ACTIVITIES as readonly string[]).includes(v);
}

export function activitiesFor(place: Place): ActivityId[] {
  return ACTIVITIES.filter((a) => POSES[a].place === place);
}

/** Resolve a full skeleton for a frame by layering its overrides on the base. */
export function skeletonAt(activity: ActivityId, frame: number): Skeleton {
  const def = POSES[activity];
  const f = def.frames[((frame % def.frames.length) + def.frames.length) % def.frames.length];
  const b = def.base;
  return {
    neck: f.neck ?? b.neck,
    hip: f.hip ?? b.hip,
    shoulder: f.shoulder ?? b.shoulder,
    armFar: { ...b.armFar, ...f.armFar },
    armNear: { ...b.armNear, ...f.armNear },
    legFar: { ...b.legFar, ...f.legFar },
    legNear: { ...b.legNear, ...f.legNear },
    headOffset: f.headOffset ?? b.headOffset,
    prop: b.prop ? ({ ...b.prop, ...(f.prop ?? {}) } as Prop) : undefined,
    breath: f.breath ?? b.breath,
  };
}
