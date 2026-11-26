import { PixelCanvas, seeded, type Pt } from "../pixel";
import { P } from "./palette";

/**
 * Hand-authored leaf stamps. Keys: o outline, d dark, m mid, l light, h highlight.
 * Drawn hanging down/right; flipped horizontally for variety.
 */
const LEAVES: string[][] = [
  [
    ".oo...",
    "ollo..",
    "omlmo.",
    "odmmo.",
    ".odmo.",
    "..oo..",
  ],
  [
    "..oo..",
    ".ohlo.",
    "omllmo",
    "odmmmo",
    ".oddo.",
    "..o...",
  ],
  [
    ".ooo.",
    "ohlmo",
    "omlmo",
    ".odmo",
    "..oo.",
  ],
  [
    "oo...",
    "olmo.",
    ".omdo",
    "..oo.",
  ],
];

const KEY = {
  o: P.foliage[0],
  d: P.foliage[1],
  m: P.foliage[2],
  l: P.foliage[3],
  h: P.foliage[4],
};

const KEY_LIT = {
  o: P.foliage[0],
  d: P.foliage[2],
  m: P.foliage[3],
  l: P.foliage[4],
  h: P.foliage[5],
};

export function leaf(c: PixelCanvas, x: number, y: number, variant: number, flip: boolean, lit = false) {
  const rows = LEAVES[variant % LEAVES.length];
  c.sprite(rows, lit ? KEY_LIT : KEY, Math.round(x - rows[0].length / 2), Math.round(y - 1), flip);
}

/** A trailing vine from `start`, drifting downward with leaves alternating sides. */
export function vine(
  c: PixelCanvas,
  start: Pt,
  length: number,
  opts: { seed: number; drift?: number; sway?: number; litSide?: "left" | "right" | "none" },
) {
  const r = seeded(opts.seed);
  let x = start[0];
  let y = start[1];
  const drift = opts.drift ?? 0;
  const sway = opts.sway ?? 1.2;
  const pts: Pt[] = [];
  for (let i = 0; i < length; i++) {
    x += drift + Math.sin(i / 5 + opts.seed) * sway * 0.35;
    y += 1;
    pts.push([x, y]);
  }
  for (let i = 1; i < pts.length; i++) c.line(pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1], P.foliage[1]);
  for (let i = 2; i < pts.length; i += 4 + Math.floor(r() * 2)) {
    const side = (i / 4) % 2 < 1;
    const [px, py] = pts[i];
    const lit = opts.litSide === "left" ? side : opts.litSide === "right" ? !side : false;
    leaf(c, px + (side ? -3 : 3), py, Math.floor(r() * LEAVES.length), side, lit);
  }
  // Tip
  const tip = pts[pts.length - 1];
  leaf(c, tip[0], tip[1], 3, r() > 0.5);
}

/** A rounded cluster of overlapping leaves (e.g. the crown of a potted plant). */
export function cluster(c: PixelCanvas, cx: number, cy: number, rx: number, ry: number, seed: number, count = 18, litFrom: "left" | "right" | "top" = "top") {
  const r = seeded(seed);
  const items: { x: number; y: number; v: number; f: boolean; lit: boolean }[] = [];
  for (let i = 0; i < count; i++) {
    const a = r() * Math.PI * 2;
    const d = Math.sqrt(r());
    const x = cx + Math.cos(a) * rx * d;
    const y = cy + Math.sin(a) * ry * d;
    const lit = litFrom === "left" ? x < cx - rx * 0.2 : litFrom === "right" ? x > cx + rx * 0.2 : y < cy - ry * 0.2;
    items.push({ x, y, v: Math.floor(r() * LEAVES.length), f: x < cx, lit });
  }
  // Back to front: lower leaves first, lit ones last so highlights sit on top.
  items.sort((a, b) => Number(a.lit) - Number(b.lit) || a.y - b.y);
  for (const it of items) leaf(c, it.x, it.y, it.v, it.f, it.lit);
}

/** Terracotta pot with rim, body taper and a light edge on the lit side. */
export function pot(c: PixelCanvas, x: number, y: number, w: number, h: number) {
  const [o, d, m, l] = P.terracotta;
  c.poly(
    [
      [x + 1, y + 3],
      [x + w - 1, y + 3],
      [x + w - 3, y + h],
      [x + 3, y + h],
    ],
    o,
  );
  c.poly(
    [
      [x + 2, y + 3],
      [x + w - 2, y + 3],
      [x + w - 4, y + h - 1],
      [x + 4, y + h - 1],
    ],
    m,
  );
  c.vline(x + 3, y + 4, y + h - 2, l);
  c.vline(x + w - 4, y + 4, y + h - 2, d);
  c.box(x, y, w, 4, m, o);
  c.hline(x + 1, x + w - 2, y + 1, l);
}
