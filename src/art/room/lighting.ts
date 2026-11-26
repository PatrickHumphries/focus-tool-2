import { PixelCanvas, bayer, rgba, rimLight, type Color } from "../pixel";
import scene from "../data/scene.json";
import { STRING_ARCS, bulbPositions } from "./decor";

const W = scene.width;
const H = scene.height;
const WIN = scene.window;

/**
 * Accumulate a quantised, dithered radial glow. Pixels keep the brightest
 * contribution so overlapping glows don't blow out. Intended for `add` blending.
 */
export function glow(
  c: PixelCanvas,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  color: Color,
  maxAlpha: number,
  opts: { bands?: number; power?: number; clip?: (x: number, y: number) => boolean } = {},
) {
  const [r, g, b] = rgba(color);
  const bands = opts.bands ?? 6;
  const power = opts.power ?? 1.6;
  for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++)
    for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
      if (!c.inside(x, y)) continue;
      if (opts.clip && !opts.clip(x, y)) continue;
      const d = Math.hypot((x - cx) / rx, (y - cy) / ry);
      if (d >= 1) continue;
      const raw = Math.pow(1 - d, power) * bands;
      const level = Math.floor(raw) + (raw - Math.floor(raw) > bayer(x, y) ? 1 : 0);
      const a = Math.round((level / bands) * maxAlpha * 255);
      if (a <= 0) continue;
      const cur = c.get(x, y);
      if (cur[3] >= a) continue;
      c.set(x, y, [r, g, b, a]);
    }
}

export function paintLampGlow(): PixelCanvas {
  const c = new PixelCanvas(W, H);
  const { x, y } = scene.lights.lamp;
  // wide warm pool
  glow(c, x + 18, y + 20, 170, 120, "#ff9a48", 0.42, { bands: 7, power: 1.5 });
  // cone of light falling onto the desk below the shade
  const cone = new PixelCanvas(W, H);
  for (let yy = 96; yy < 214; yy++) {
    const t = (yy - 96) / (214 - 96);
    const half = 16 + t * 70;
    for (let xx = Math.round(x - half); xx <= Math.round(x + half + t * 20); xx++) {
      const edge = Math.abs(xx - (x + t * 10)) / half;
      const v = (1 - edge) * (1 - t * 0.6) * 0.32;
      if (v <= 0) continue;
      const lv = Math.floor(v * 10) / 10 + (v * 10 - Math.floor(v * 10) > bayer(xx, yy) ? 0.1 : 0);
      if (lv > 0) cone.set(xx, yy, [255, 190, 110, Math.round(lv * 255)]);
    }
  }
  c.blit(cone, 0, 0);
  // hot spot right at the shade mouth
  glow(c, x, y, 30, 14, "#ffd890", 0.35, { bands: 4 });
  return c;
}

/** Rim light on edges facing the lamp, computed from the furniture silhouettes. */
export function paintLampRim(silhouettes: PixelCanvas): PixelCanvas {
  const { x, y } = scene.lights.lamp;
  return rimLight(silhouettes, [x, y + 4], "#ffb766", { maxDist: 120, strength: 1 });
}

export function paintStringGlow(): PixelCanvas {
  const c = new PixelCanvas(W, H);
  for (const arc of STRING_ARCS) {
    const mid = (arc.x0 + arc.x1) / 2;
    glow(c, mid, arc.y + arc.sag * 0.6, (arc.x1 - arc.x0) * 0.75, 46, "#ffae5a", 0.16, { bands: 4 });
    for (const [bx, by] of bulbPositions(arc)) glow(c, bx, by + 2, 9, 9, "#ffc878", 0.55, { bands: 4, power: 1.3 });
  }
  return c;
}

export function paintWindowGlow(kind: "sunset" | "night"): PixelCanvas {
  const c = new PixelCanvas(W, H);
  const cx = WIN.x + WIN.w / 2;
  const cy = WIN.y + WIN.h / 2;
  const col = kind === "sunset" ? "#ff7a5a" : "#5a6ad0";
  const strength = kind === "sunset" ? 0.2 : 0.14;
  // halo around the window on the wall
  glow(c, cx, cy + 6, WIN.w * 0.95, WIN.h * 0.95, col, strength, { bands: 5 });
  // light falling onto the floor in front of the window
  const floorCol = kind === "sunset" ? "#ff8a60" : "#6a7ae0";
  for (let yy = scene.floorY + 2; yy < 250; yy++) {
    const t = (yy - scene.floorY) / (250 - scene.floorY);
    const x0 = WIN.x - 6 + t * 30;
    const x1 = WIN.x + WIN.w + 8 + t * 40;
    for (let xx = Math.round(x0); xx <= Math.round(x1); xx++) {
      const edge = Math.min(xx - x0, x1 - xx) / 12;
      const v = Math.min(1, edge) * (1 - t) * (kind === "sunset" ? 0.22 : 0.14);
      const level = Math.floor(v * 12 + bayer(xx, yy)) / 12;
      if (level > 0) {
        const [r, g, b] = rgba(floorCol);
        const cur = c.get(xx, yy);
        const a = Math.round(level * 255);
        if (a > cur[3]) c.set(xx, yy, [r, g, b, a]);
      }
    }
  }
  return c;
}

/**
 * Multiply layer: white everywhere except where the open sky shows through the
 * glass, so the view keeps its brightness while blinds, frame and mullion
 * darken with the rest of the room.
 */
export function paintAmbient(...occluders: PixelCanvas[]): PixelCanvas {
  const c = new PixelCanvas(W, H);
  c.rect(0, 0, W, H, "#ffffff");
  for (let y = WIN.y; y < WIN.y + WIN.h; y++)
    for (let x = WIN.x; x < WIN.x + WIN.w; x++) if (!occluders.some((o) => o.alpha(x, y) > 128)) c.clear(x, y);
  return c;
}

export function paintScreenGlow(): PixelCanvas {
  const c = new PixelCanvas(W, H);
  const { x, y } = scene.lights.screen;
  glow(c, x + 14, y, 42, 30, "#7aa8ff", 0.3, { bands: 5, power: 1.4 });
  return c;
}

/** A soft highlight outline used when hovering an interactive piece of furniture. */
export function paintHoverOutline(shape: PixelCanvas, color = "#ffe9b8b0"): PixelCanvas {
  const tmp = new PixelCanvas(W, H);
  // Only solid furniture pixels; soft floor shadows would make a boxy outline.
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (shape.alpha(x, y) > 200) tmp.set(x, y, "#000000");
  const ring = tmp.clone();
  ring.outline(color);
  // keep only the outline ring
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (tmp.alpha(x, y)) ring.clear(x, y);
  return ring;
}
