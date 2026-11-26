import options from "@/art/data/room-options.json";
import { isActivity, type ActivityId } from "@/art/character/poses";
import { DEFAULT_APPEARANCE, sanitizeAppearance, type Appearance } from "@/art/character/appearance";

export type RoomChoices = {
  bedding: string;
  desk: string;
  prints: string;
  window: string;
  lamp: boolean;
  stringLights: boolean;
};

export const ROOM_OPTIONS = options;

export const DEFAULT_ROOM: RoomChoices = {
  bedding: "lilac-check",
  desk: "oak",
  prints: "dusk-peaks",
  window: "sunset",
  lamp: true,
  stringLights: true,
};

export function sanitizeRoom(input: unknown): RoomChoices {
  const src = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  const pick = (list: { id: string }[], v: unknown, fb: string) => (typeof v === "string" && list.some((o) => o.id === v) ? v : fb);
  return {
    bedding: pick(options.bedding, src.bedding, DEFAULT_ROOM.bedding),
    desk: pick(options.desk, src.desk, DEFAULT_ROOM.desk),
    prints: pick(options.prints, src.prints, DEFAULT_ROOM.prints),
    window: pick(options.window, src.window, DEFAULT_ROOM.window),
    lamp: typeof src.lamp === "boolean" ? src.lamp : DEFAULT_ROOM.lamp,
    stringLights: typeof src.stringLights === "boolean" ? src.stringLights : DEFAULT_ROOM.stringLights,
  };
}

export type RoomState = { appearance: Appearance; room: RoomChoices; activity: ActivityId };

export const DEFAULT_ROOM_STATE: RoomState = { appearance: DEFAULT_APPEARANCE, room: DEFAULT_ROOM, activity: "type" };

export function sanitizeRoomState(input: { appearance?: unknown; room?: unknown; activity?: unknown }): RoomState {
  return {
    appearance: sanitizeAppearance(input.appearance),
    room: sanitizeRoom(input.room),
    activity: isActivity(input.activity) ? input.activity : "type",
  };
}
