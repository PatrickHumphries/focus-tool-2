import { PixelCanvas, bayer, rand, seeded, type Pt } from "../pixel";
import scene from "../data/scene.json";
import { P, type Ramp } from "./palette";
import { cluster, pot, vine } from "./foliage";

const W = scene.width;
const H = scene.height;
const D = scene.desk;

/* ---------------------------------------------------------------- desk */

function grain(c: PixelCanvas, x: number, y: number, w: number, h: number, ramp: Ramp, seed: number) {
  const r = seeded(seed);
  for (let i = 0; i < (w * h) / 22; i++) {
    const gx = x + Math.floor(r() * w);
    const gy = y + Math.floor(r() * h);
    c.pxOnto(gx, gy, ramp.dark + "80");
    c.pxOnto(gx + 1, gy, ramp.dark + "50");
  }
}

/** Desk top surface, far leg and floor shadow: drawn behind the seated character. */
export function paintDeskBack(ramp: Ramp): PixelCanvas {
  const c = new PixelCanvas(W, H);
  // floor shadow under the desk
  for (let y = 204; y < 214; y++)
    for (let x = D.x0 - 2; x < D.x1 + 6; x++) if (bayer(x, y) < 0.55 - (y - 204) * 0.04) c.px(x, y, "#12060640");
  // far leg (darker, slightly inset)
  c.rect(D.x1 - 15, D.frontY + 3, 4, 38, ramp.outline);
  c.rect(D.x1 - 14, D.frontY + 3, 2, 37, ramp.dark);
  // modesty panel between pedestal and far leg, recessed
  c.rect(62, D.frontY + 3, D.x1 - 77, 14, ramp.outline);
  c.rect(63, D.frontY + 3, D.x1 - 79, 12, ramp.dark);
  c.hline(63, D.x1 - 17, D.frontY + 14, "#00000040");
  // top surface (seen slightly from above)
  const top = D.topY;
  c.rect(D.x0, top - 1, D.x1 - D.x0 + 1, 5, ramp.outline);
  c.rect(D.x0 + 1, top, D.x1 - D.x0 - 1, 4, ramp.light);
  c.hline(D.x0 + 1, D.x1 - 1, top, ramp.mid);
  c.hline(D.x0 + 1, D.x1 - 1, top + 3, ramp.pale);
  grain(c, D.x0 + 1, top, D.x1 - D.x0 - 1, 3, ramp, 5);
  return c;
}

/** Desk front edge, drawer pedestal and front leg: drawn in front of the character. */
export function paintDeskFront(ramp: Ramp): PixelCanvas {
  const c = new PixelCanvas(W, H);
  const fy = D.frontY;
  // front edge of the top
  c.rect(D.x0 - 1, fy - 1, D.x1 - D.x0 + 3, 5, ramp.outline);
  c.rect(D.x0, fy, D.x1 - D.x0 + 1, 3, ramp.mid);
  c.hline(D.x0, D.x1, fy, ramp.light);
  // pedestal with drawers
  const px0 = D.x0 + 2;
  const px1 = 62;
  c.rect(px0, fy + 3, px1 - px0 + 1, 206 - fy - 3, ramp.outline);
  c.rect(px0 + 1, fy + 3, px1 - px0 - 1, 206 - fy - 4, ramp.mid);
  c.vline(px0 + 1, fy + 3, 204, ramp.light);
  c.vline(px1 - 1, fy + 3, 204, ramp.dark);
  grain(c, px0 + 2, fy + 3, px1 - px0 - 3, 206 - fy - 6, ramp, 9);
  const drawers = [fy + 6, fy + 20];
  for (const dy of drawers) {
    c.rect(px0 + 3, dy, px1 - px0 - 5, 12, ramp.outline);
    c.rect(px0 + 4, dy + 1, px1 - px0 - 7, 10, ramp.mid);
    c.hline(px0 + 4, px1 - 4, dy + 1, ramp.light);
    c.hline(px0 + 4, px1 - 4, dy + 10, ramp.dark);
    // brass handle
    const hx = Math.floor((px0 + px1) / 2) - 3;
    c.rect(hx, dy + 4, 7, 2, "#3a2410");
    c.hline(hx + 1, hx + 5, dy + 4, "#d8a850");
  }
  // kick plate
  c.rect(px0 + 1, 202, px1 - px0 - 1, 3, ramp.dark);
  // front leg
  c.rect(D.x1 - 7, fy + 3, 7, 210 - fy - 3, ramp.outline);
  c.rect(D.x1 - 6, fy + 3, 5, 210 - fy - 4, ramp.mid);
  c.vline(D.x1 - 6, fy + 3, 208, ramp.light);
  c.vline(D.x1 - 2, fy + 3, 208, ramp.dark);
  return c;
}

/* ---------------------------------------------------------------- monitor, screen, lamp, mug */

export const SCREEN = scene.screen;

export function paintMonitor(): PixelCanvas {
  const c = new PixelCanvas(W, H);
  const m = P.metal;
  const s = SCREEN;
  // stand
  c.rect(s.x + 7, s.y + s.h + 2, 6, 15, P.ink);
  c.rect(s.x + 8, s.y + s.h + 2, 4, 14, m.mid);
  c.vline(s.x + 8, s.y + s.h + 2, s.y + s.h + 15, m.light);
  c.rect(s.x + 1, D.topY - 3, 18, 3, P.ink);
  c.hline(s.x + 2, s.x + 17, D.topY - 3, m.light);
  c.hline(s.x + 2, s.x + 17, D.topY - 2, m.mid);
  // casing depth on the left (we see it at a slight angle)
  c.poly(
    [
      [s.x - 6, s.y],
      [s.x - 2, s.y - 2],
      [s.x - 2, s.y + s.h + 4],
      [s.x - 6, s.y + s.h + 1],
    ],
    P.ink,
  );
  c.poly(
    [
      [s.x - 5, s.y + 1],
      [s.x - 2, s.y - 1],
      [s.x - 2, s.y + s.h + 3],
      [s.x - 5, s.y + s.h],
    ],
    m.dark,
  );
  // bezel
  c.rect(s.x - 2, s.y - 2, s.w + 4, s.h + 6, P.ink);
  c.rect(s.x - 1, s.y - 1, s.w + 2, s.h + 4, m.mid);
  c.hline(s.x - 1, s.x + s.w, s.y - 1, m.light);
  c.hline(s.x, s.x + s.w - 1, s.y + s.h + 1, m.dark);
  c.px(s.x + s.w - 1, s.y + s.h + 2, "#7ae0a0");
  // screen area left transparent-black (slot filled at runtime)
  c.rect(s.x, s.y, s.w, s.h, "#0d0a18");
  return c;
}

/** Screen contents drawn into a canvas exactly the size of the screen. */
export function paintScreen(kind: "wallpaper" | "code" | "off", frame = 0): PixelCanvas {
  const s = SCREEN;
  const c = new PixelCanvas(s.w, s.h);
  if (kind === "off") {
    c.rect(0, 0, s.w, s.h, "#0d0a18");
    for (let i = 0; i < 6; i++) c.px(s.w - 3 - i, 2 + i, "#ffffff14");
    return c;
  }
  if (kind === "wallpaper") {
    c.vgradient(0, 0, s.w, s.h, ["#2a3a8a", "#4a5ab0", "#8a8ad0", "#c4a0d0"]);
    const pk = [Math.floor(s.w * 0.55), 6];
    for (let y = pk[1]; y < s.h; y++) {
      const d = y - pk[1];
      c.hline(pk[0] - d, pk[0] + Math.floor(d * 0.7), y, d < 4 ? "#f4f0ff" : "#5a5aa0");
    }
    c.rect(0, s.h - 5, s.w, 5, "#2a2a60");
    return c;
  }
  // code editor with scrolling lines
  c.rect(0, 0, s.w, s.h, "#18142a");
  c.rect(0, 0, s.w, 2, "#2a2440");
  c.rect(0, 2, 3, s.h - 2, "#201a34");
  const cols = ["#7ac6e8", "#e8a868", "#a6d882", "#d88ac8", "#c8c0e0"];
  const r = seeded(99);
  const lines: { indent: number; parts: [number, string][] }[] = [];
  for (let i = 0; i < 40; i++) {
    const indent = [0, 2, 2, 4, 4, 2][Math.floor(r() * 6)];
    const parts: [number, string][] = [];
    let n = 1 + Math.floor(r() * 3);
    while (n--) parts.push([2 + Math.floor(r() * 5), cols[Math.floor(r() * cols.length)]]);
    lines.push({ indent, parts });
  }
  const start = frame * 1;
  for (let row = 0; row < 10; row++) {
    const ln = lines[(start + row) % lines.length];
    const y = 4 + row * 2;
    let x = 4 + ln.indent;
    for (const [len, col] of ln.parts) {
      c.hline(x, Math.min(s.w - 2, x + len - 1), y, col);
      x += len + 1;
    }
  }
  // cursor on the last line, blinking on odd frames
  if (frame % 2 === 0) c.rect(8 + (frame % 5), 4 + 9 * 2 - 1, 1, 3, "#ffffff");
  return c;
}

export function paintLamp(on: boolean): PixelCanvas {
  const c = new PixelCanvas(W, H);
  const x = scene.lights.lamp.x;
  const m = P.metal;
  // base on desk
  c.rect(x - 7, D.topY - 3, 15, 4, P.ink);
  c.rect(x - 6, D.topY - 3, 13, 2, on ? "#8a6a50" : m.mid);
  c.hline(x - 6, x + 6, D.topY - 3, on ? "#d8a070" : m.light);
  // pole
  c.rect(x - 1, 96, 3, D.topY - 98, P.ink);
  c.vline(x, 96, D.topY - 3, on ? "#d0a070" : m.light);
  // shade: trapezoid
  const top = 72;
  const bot = 96;
  const shade: Pt[] = [
    [x - 8, top],
    [x + 9, top],
    [x + 16, bot],
    [x - 15, bot],
  ];
  c.poly(
    [
      [x - 9, top - 1],
      [x + 10, top - 1],
      [x + 17, bot + 1],
      [x - 16, bot + 1],
    ],
    on ? "#6a3a20" : P.ink,
  );
  if (on) {
    c.poly(shade, "#f6b866");
    // inner glow bands brighter toward the bottom
    for (let y = top; y < bot; y++) {
      const t = (y - top) / (bot - top);
      const half = 8 + t * 15;
      for (let xx = Math.round(x - half); xx <= Math.round(x + half); xx++) {
        const edge = Math.abs(xx - x) / half;
        const v = t * 0.7 + (1 - edge) * 0.5;
        const col = v > 0.95 ? "#fff3cc" : v > 0.75 ? "#ffe2a0" : v > 0.55 ? "#ffd086" : "#f6b866";
        if (bayer(xx, y) < 0.9) c.pxOnto(xx, y, col);
      }
    }
    c.hline(x - 15, x + 16, bot, "#fff6dc");
    c.hline(x - 8, x + 9, top, "#e09a50");
  } else {
    c.poly(shade, "#9c8a78");
    for (let y = top; y < bot; y++) c.pxOnto(x - 8 - Math.floor(((y - top) / (bot - top)) * 7) + 1, y, "#b6a490");
    for (let y = top; y < bot; y++) c.pxOnto(x + 9 + Math.floor(((y - top) / (bot - top)) * 7) - 1, y, "#6e6052");
    c.hline(x - 14, x + 15, bot, "#5e5246");
  }
  // finial
  c.rect(x - 1, top - 3, 3, 2, on ? "#d0a070" : m.light);
  return c;
}

export function paintMug(): PixelCanvas {
  const c = new PixelCanvas(W, H);
  const x = 74;
  const y = D.topY - 9;
  c.rect(x, y, 9, 10, P.ink);
  c.rect(x + 1, y + 1, 7, 8, "#e8ded4");
  c.vline(x + 1, y + 1, y + 8, "#fff8f0");
  c.vline(x + 7, y + 1, y + 8, "#b8aaa4");
  c.hline(x + 1, x + 7, y + 1, "#5a3a2a"); // coffee
  // handle
  c.rect(x + 9, y + 2, 3, 6, P.ink);
  c.rect(x + 9, y + 3, 2, 4, "#e8ded4");
  c.px(x + 10, y + 4, P.ink);
  c.px(x + 10, y + 5, P.ink);
  // tiny moon motif
  c.px(x + 4, y + 4, "#c86a8a");
  c.px(x + 3, y + 5, "#c86a8a");
  c.px(x + 4, y + 6, "#c86a8a");
  return c;
}

/* ---------------------------------------------------------------- chair */

export function paintChair(): PixelCanvas {
  const c = new PixelCanvas(W, H);
  const p = P.chair;
  // floor shadow
  for (let y = 210; y < 217; y++) for (let x = 112; x < 158; x++) if (bayer(x, y) < 0.5 - (y - 210) * 0.06) c.px(x, y, "#10060840");
  // star base with casters
  const hub: Pt = [134, 205];
  for (const [fx, fy] of [[114, 210], [124, 212], [146, 212], [156, 210]] as const) {
    c.stroke(hub, [fx, fy - 2], 1.2, P.ink);
    c.stroke(hub, [fx, fy - 2], 0.5, p.mid);
    c.rect(fx - 2, fy - 2, 4, 4, P.ink);
    c.px(fx - 1, fy - 1, p.light);
  }
  // gas lift
  c.rect(132, 184, 5, 22, P.ink);
  c.rect(133, 184, 3, 21, P.metal.mid);
  c.vline(133, 184, 204, P.metal.light);
  // backrest support
  c.stroke([146, 182], [151, 168], 1.6, P.ink);
  c.stroke([146, 182], [151, 168], 0.8, p.dark);
  // backrest cushion (tilted, rounded)
  const back: Pt[] = [
    [143, 136],
    [152, 134],
    [157, 140],
    [156, 170],
    [150, 174],
    [143, 172],
    [141, 160],
  ];
  c.poly(back.map(([x, y]) => [x - 1, y - 1] as Pt), P.ink);
  c.poly(
    back.map(([x, y]) => [x + 1, y + 1] as Pt),
    P.ink,
  );
  c.poly(back, p.mid);
  for (let y = 136; y < 172; y++) {
    c.pxOnto(143 + Math.floor((y - 136) * 0.0), y, p.light);
    c.pxOnto(155, y, p.dark);
    c.pxOnto(154, y, p.dark);
  }
  c.hline(145, 151, 136, p.pale);
  // stitched panel lines
  for (let y = 146; y < 166; y += 9) c.hline(145, 152, y, p.dark);
  // seat cushion
  c.rect(112, 176, 40, 8, P.ink);
  c.rect(113, 177, 38, 6, p.mid);
  c.hline(113, 150, 177, p.pale);
  c.hline(113, 150, 178, p.light);
  c.hline(113, 150, 182, p.dark);
  c.px(112, 176, "#00000000");
  c.px(151, 176, "#00000000");
  return c;
}

/** Armrest in front of the sitter's hip. */
export function paintChairArm(): PixelCanvas {
  const c = new PixelCanvas(W, H);
  const p = P.chair;
  c.rect(138, 169, 4, 9, P.ink);
  c.vline(139, 169, 177, p.mid);
  c.vline(140, 169, 177, p.dark);
  c.rect(124, 166, 22, 4, P.ink);
  c.hline(125, 144, 167, p.light);
  c.hline(125, 144, 168, p.mid);
  return c;
}

/* ---------------------------------------------------------------- bed */

export const BED = { x0: 332, x1: 462, mattressTop: 180, railY: 196, headX: 462 };

export function paintBed(): PixelCanvas {
  const c = new PixelCanvas(W, H);
  const b = P.bedWood;
  const s = P.sheet;
  // floor shadow
  for (let y = 210; y < 219; y++) for (let x = BED.x0 - 4; x < 478; x++) if (bayer(x, y) < 0.6 - (y - 210) * 0.06) c.px(x, y, "#10060840");
  // headboard (against right wall)
  c.rect(460, 146, 16, 68, b.outline);
  c.rect(461, 150, 14, 63, b.mid);
  for (let x = 463; x < 474; x += 4) {
    c.vline(x, 152, 210, b.dark);
    c.vline(x + 1, 152, 210, b.light);
  }
  c.rect(458, 145, 20, 5, b.outline);
  c.hline(459, 476, 146, b.pale);
  c.hline(459, 476, 147, b.light);
  // mattress
  c.rect(BED.x0, BED.mattressTop - 1, BED.x1 - BED.x0 + 1, 18, s.outline);
  c.rect(BED.x0 + 1, BED.mattressTop, BED.x1 - BED.x0 - 1, 16, s.mid);
  c.hline(BED.x0 + 1, BED.x1 - 1, BED.mattressTop, s.pale);
  c.hline(BED.x0 + 1, BED.x1 - 1, BED.mattressTop + 1, s.light);
  c.hline(BED.x0 + 1, BED.x1 - 1, BED.mattressTop + 14, s.dark);
  // side rail
  c.rect(BED.x0 - 2, BED.railY, BED.x1 - BED.x0 + 4, 8, b.outline);
  c.rect(BED.x0 - 1, BED.railY + 1, BED.x1 - BED.x0 + 2, 6, b.mid);
  c.hline(BED.x0 - 1, BED.x1 + 1, BED.railY + 1, b.pale);
  c.hline(BED.x0 - 1, BED.x1 + 1, BED.railY + 6, b.dark);
  // legs
  for (const lx of [BED.x0, BED.x1 - 6]) {
    c.rect(lx, BED.railY + 8, 6, 9, b.outline);
    c.rect(lx + 1, BED.railY + 8, 4, 8, b.mid);
    c.vline(lx + 1, BED.railY + 8, BED.railY + 15, b.light);
  }
  // footboard post on the left
  c.rect(BED.x0 - 6, 182, 7, 34, b.outline);
  c.rect(BED.x0 - 5, 184, 5, 31, b.mid);
  c.vline(BED.x0 - 5, 184, 213, b.light);
  c.rect(BED.x0 - 7, 180, 9, 4, b.outline);
  c.hline(BED.x0 - 6, BED.x0, 181, b.pale);
  return c;
}

export function paintPillow(): PixelCanvas {
  const c = new PixelCanvas(W, H);
  const p = P.pillow;
  const shape: Pt[] = [
    [433, 168],
    [440, 162],
    [452, 161],
    [460, 165],
    [460, 180],
    [452, 182],
    [438, 182],
    [432, 178],
  ];
  c.poly(shape.map(([x, y]) => [x - 1, y - 1] as Pt), p.outline);
  c.poly(shape.map(([x, y]) => [x + 1, y + 1] as Pt), p.outline);
  c.poly(shape, p.mid);
  // soft shading: light top-left, darker bottom
  for (let y = 161; y < 183; y++)
    for (let x = 432; x < 461; x++) {
      const t = (y - 161) / 21;
      if (t < 0.3 && x < 452) c.pxOnto(x, y, p.light);
      if (t < 0.15 && x < 446 && x > 438) c.pxOnto(x, y, p.pale);
      if (t > 0.75) c.pxOnto(x, y, p.dark);
    }
  c.line(444, 166, 450, 172, p.dark);
  c.line(445, 166, 449, 170, p.dark + "80");
  return c;
}

/* ---------------------------------------------------------------- quilt */

type QuiltRamp = Ramp;

function quiltPattern(pattern: string, x: number, y: number, r: QuiltRamp): string {
  if (pattern === "check") {
    const a = Math.floor(x / 6) % 2 === 0;
    const b = Math.floor(y / 6) % 2 === 0;
    if (a && b) return r.dark;
    if (a || b) return r.mid;
    return r.light;
  }
  if (pattern === "stripe") {
    const m = ((x % 14) + 14) % 14;
    if (m < 4) return r.dark;
    if (m < 5) return r.pale;
    return r.mid;
  }
  // patchwork: irregular squares
  const cx = Math.floor(x / 9);
  const cy = Math.floor(y / 8);
  const v = rand(cx, cy, 13);
  const tone = v < 0.3 ? r.dark : v < 0.65 ? r.mid : v < 0.9 ? r.light : r.pale;
  if (x % 9 === 0 || y % 8 === 0) return r.outline + "90";
  return tone;
}

/**
 * The quilt as a polygon with a pattern, folds, a lit top surface and a turned-down band.
 * `topContour` describes the top silhouette from left to right.
 */
function quilt(c: PixelCanvas, topContour: Pt[], rightX: number, pattern: string, r: QuiltRamp, foldSeed: number) {
  const dropY = 206;
  const left = topContour[0][0];
  // hem: wavy bottom edge
  const hem: Pt[] = [];
  for (let x = rightX; x >= left - 2; x -= 3) hem.push([x, dropY + Math.round(Math.sin(x / 7 + foldSeed) * 1.5)]);
  const poly: Pt[] = [...topContour, [rightX, topContour[topContour.length - 1][1]], [rightX, 186], ...hem, [left - 3, 196], [left - 2, 186]];
  const tmp = new PixelCanvas(W, H);
  tmp.poly(poly, r.mid);
  // pattern + shading
  const topAt = (x: number) => {
    for (let y = 0; y < H; y++) if (tmp.alpha(x, y)) return y;
    return H;
  };
  const edgeY = 186; // where the top surface turns into the drape
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      if (!tmp.alpha(x, y)) continue;
      let col = quiltPattern(pattern, x, y, r);
      const ty = topAt(x);
      const onTop = y < edgeY;
      // drape folds: periodic darker bands
      const fold = Math.sin((x + foldSeed * 3) / 6.5) + Math.sin((x + foldSeed) / 2.7) * 0.4;
      if (!onTop && fold < -0.9) col = r.dark;
      if (!onTop && fold > 1.1 && bayer(x, y) < 0.5) col = r.light;
      if (onTop && y - ty < 2) col = r.pale;
      if (onTop && y >= edgeY - 2) col = r.light;
      if (!onTop && y <= edgeY + 1) col = r.dark;
      // shade the drape toward the bottom
      if (!onTop && y > dropY - 4 && bayer(x, y) < 0.5) col = r.dark;
      tmp.set(x, y, col);
    }
  tmp.outline(r.outline);
  // stitching along the edge
  for (let x = left; x < rightX; x += 3) tmp.pxOnto(x, edgeY - 1, r.outline + "60");
  c.blit(tmp, 0, 0);
}

const FLAT_TOP: Pt[] = [
  [330, 179],
  [360, 178],
  [400, 178],
  [430, 177],
  [440, 178],
];

/** Flat quilt with the top turned down near the pillow. */
export function paintQuiltFlat(pattern: string, r: QuiltRamp): PixelCanvas {
  const c = new PixelCanvas(W, H);
  quilt(c, FLAT_TOP, 440, pattern, r, 2);
  turnDown(c, 432, 440, 176, r);
  return c;
}

/** Quilt drawn over a sleeper; `breath` lifts the chest a pixel. */
export function paintQuiltSleep(pattern: string, r: QuiltRamp, breath: 0 | 1): PixelCanvas {
  const c = new PixelCanvas(W, H);
  const b = breath;
  const top: Pt[] = [
    [330, 179],
    [342, 175],
    [350, 173],
    [360, 175],
    [372, 172],
    [382, 173],
    [394, 170],
    [404, 169 - b],
    [414, 166 - b],
    [423, 164 - b],
    [430, 165],
    [434, 168],
  ];
  quilt(c, top, 435, pattern, r, 4);
  turnDown(c, 425, 435, 164 - b, r);
  return c;
}

function turnDown(c: PixelCanvas, x0: number, x1: number, y: number, r: QuiltRamp) {
  // the folded-back band shows the paler underside
  c.poly(
    [
      [x0, y],
      [x1, y + 1],
      [x1 + 2, 192],
      [x0 + 2, 190],
    ],
    r.outline,
  );
  c.poly(
    [
      [x0 + 1, y + 1],
      [x1 - 1, y + 2],
      [x1 + 1, 191],
      [x0 + 2, 189],
    ],
    r.pale,
  );
  for (let yy = y + 2; yy < 190; yy++) c.pxOnto(x1, yy, r.light);
}

/* ---------------------------------------------------------------- desk plant (foreground) */

export function paintDeskPlant(): PixelCanvas {
  const c = new PixelCanvas(W, H);
  const x = 20;
  const y = D.topY - 10;
  pot(c, x, y, 12, 10);
  vine(c, [x + 2, y + 6], 46, { seed: 51, drift: -0.12, litSide: "right" });
  vine(c, [x + 8, y + 7], 34, { seed: 53, drift: 0.02, litSide: "right" });
  vine(c, [x + 5, y + 6], 22, { seed: 57, drift: -0.05, litSide: "right" });
  cluster(c, x + 6, y - 3, 9, 5, 59, 16, "right");
  return c;
}
