import data from "../data/appearance.json";

export type Ramp4 = [string, string, string, string];

export type Appearance = {
  skin: string;
  hairStyle: string;
  hairColor: string;
  top: string;
  topColor: string;
  bottom: string;
  bottomColor: string;
  cap: boolean;
  capColor: string;
  headphones: boolean;
  headphonesColor: string;
  glasses: string;
  facialHair: string;
};

export const APPEARANCE_OPTIONS = data;

export const DEFAULT_APPEARANCE: Appearance = {
  skin: "peach",
  hairStyle: "short",
  hairColor: "brown",
  top: "hoodie",
  topColor: "charcoal",
  bottom: "jeans",
  bottomColor: "khaki",
  cap: true,
  capColor: "cream",
  headphones: true,
  headphonesColor: "graphite",
  glasses: "none",
  facialHair: "beard",
};

type Opt = { id: string; ramp?: string[] };

function pick<T extends Opt>(list: T[], id: string): T {
  return list.find((o) => o.id === id) ?? list[0];
}

export function ramp(list: Opt[], id: string): Ramp4 {
  return pick(list, id).ramp as Ramp4;
}

/** Normalises arbitrary input into a valid appearance (unknown ids fall back to defaults). */
export function sanitizeAppearance(input: unknown): Appearance {
  const src = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  const valid = (key: keyof typeof data, v: unknown, fallback: string) =>
    typeof v === "string" && (data[key] as Opt[]).some((o) => o.id === v) ? v : fallback;
  const d = DEFAULT_APPEARANCE;
  return {
    skin: valid("skin", src.skin, d.skin),
    hairStyle: valid("hairStyle", src.hairStyle, d.hairStyle),
    hairColor: valid("hairColor", src.hairColor, d.hairColor),
    top: valid("top", src.top, d.top),
    topColor: valid("topColor", src.topColor, d.topColor),
    bottom: valid("bottom", src.bottom, d.bottom),
    bottomColor: valid("bottomColor", src.bottomColor, d.bottomColor),
    cap: typeof src.cap === "boolean" ? src.cap : d.cap,
    capColor: valid("capColor", src.capColor, d.capColor),
    headphones: typeof src.headphones === "boolean" ? src.headphones : d.headphones,
    headphonesColor: valid("headphonesColor", src.headphonesColor, d.headphonesColor),
    glasses: valid("glasses", src.glasses, d.glasses),
    facialHair: valid("facialHair", src.facialHair, d.facialHair),
  };
}

export function appearanceKey(a: Appearance): string {
  return [a.skin, a.hairStyle, a.hairColor, a.top, a.topColor, a.bottom, a.bottomColor, a.cap ? a.capColor : "-", a.headphones ? a.headphonesColor : "-", a.glasses, a.facialHair].join("|");
}
