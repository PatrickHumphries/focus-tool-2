import { PixelCanvas, bayer, seeded, type Pt } from "../pixel";
import scene from "../data/scene.json";
import { P } from "./palette";
import { cluster, pot, vine } from "./foliage";

const W = scene.width;
const H = scene.height;

/** Static wall decor: hanging planter, small shelf with photo, bookshelf with books and trailing plant. */
export function paintDecor(): PixelCanvas {
  const c = new PixelCanvas(W, H);
  hangingPlanter(c, 22, 60);
  miniShelf(c, 104, 100);
  bookshelf(c, 350, 84);
  return c;
}

function hangingPlanter(c: PixelCanvas, cx: number, potY: number) {
  // ceiling hook and macrame ropes
  c.rect(cx - 1, 6, 3, 2, P.metal.mid);
  for (const dx of [-7, 0, 7]) c.line(cx, 8, cx + dx, potY, P.rope[0]);
  c.line(cx + 1, 8, cx + 7, potY, P.rope[1] + "90");
  // knot
  c.rect(cx - 1, potY - 14, 3, 2, P.rope[1]);
  pot(c, cx - 8, potY, 16, 11);
  // crown of leaves and long trailing vines
  vine(c, [cx - 6, potY + 4], 62, { seed: 3, drift: -0.05, litSide: "right" });
  vine(c, [cx + 4, potY + 6], 78, { seed: 7, drift: 0.02, sway: 1.6, litSide: "right" });
  vine(c, [cx - 1, potY + 6], 48, { seed: 11, drift: 0.12, litSide: "right" });
  vine(c, [cx + 8, potY + 3], 34, { seed: 17, drift: 0.2, litSide: "right" });
  cluster(c, cx, potY - 1, 11, 5, 21, 20, "right");
}

function miniShelf(c: PixelCanvas, x: number, y: number) {
  const wd = P.windowWood;
  // framed photo leaning on the shelf: sunset pines
  const fx = x + 5;
  const fy = y - 26;
  c.rect(fx + 2, fy + 2, 22, 26, "#10081860");
  c.box(fx, fy, 22, 26, wd.mid, wd.outline);
  c.hline(fx + 1, fx + 20, fy + 1, wd.pale);
  c.rect(fx + 3, fy + 3, 16, 20, "#ead6b8");
  c.vgradient(fx + 4, fy + 4, 14, 18, ["#e08a4a", "#f0a858", "#f8c878"]);
  for (const [px, ph] of [[fx + 6, 10], [fx + 10, 14], [fx + 14, 9]] as const) {
    for (let j = 0; j < ph; j++) {
      const half = Math.floor((j / ph) * 3);
      c.hline(px - half, px + half, fy + 21 - ph + j, "#5a2a3a");
    }
  }
  c.rect(fx + 4, fy + 20, 14, 2, "#5a2a3a");
  // shelf plank + brackets
  c.rect(x, y, 32, 4, wd.outline);
  c.rect(x + 1, y, 30, 2, wd.light);
  c.hline(x + 1, x + 30, y + 2, wd.dark);
  for (const bx of [x + 4, x + 25]) {
    c.line(bx, y + 4, bx + 3, y + 8, wd.outline);
    c.vline(bx, y + 4, y + 9, wd.outline);
  }
  c.rect(x + 2, y + 4, 28, 2, "#10081840");
}

function bookshelf(c: PixelCanvas, x: number, y: number) {
  const wd = P.windowWood;
  const w = 58;
  const h = 64;
  // shadow on wall
  c.rect(x + 3, y + 3, w, h, "#0c061450");
  // back panel
  c.rect(x, y, w, h, wd.outline);
  c.rect(x + 3, y + 3, w - 6, h - 6, "#2e1d24");
  for (let yy = y + 3; yy < y + h - 3; yy++) for (let xx = x + 3; xx < x + w - 3; xx++) if (bayer(xx, yy) < 0.12) c.px(xx, yy, "#3a2830");
  // sides
  c.rect(x + 1, y, 3, h, wd.mid);
  c.vline(x + 1, y, y + h - 1, wd.light);
  c.rect(x + w - 4, y, 3, h, wd.mid);
  c.vline(x + w - 2, y, y + h - 1, wd.dark);
  // shelves
  const shelves = [y, y + 31, y + h - 4];
  for (const sy of shelves) {
    c.rect(x, sy, w, 4, wd.outline);
    c.rect(x + 1, sy, w - 2, 2, wd.pale);
    c.hline(x + 1, x + w - 2, sy + 2, wd.mid);
  }
  // Legs/brackets under the bottom
  c.rect(x + 3, y + h, 3, 3, wd.outline);
  c.rect(x + w - 6, y + h, 3, 3, wd.outline);

  const r = seeded(77);
  // Row 1 books (between shelves[0] and shelves[1])
  booksRow(c, x + 4, shelves[0] + 4, shelves[1], x + w - 4, r, { leanAt: 6, plantAt: 40 });
  booksRow(c, x + 4, shelves[1] + 4, shelves[2], x + w - 4, r, { stackAt: 26 });

  // Books lying on top + trailing plant pot
  const top = y;
  const stack: [number, number, string][] = [
    [x + 24, 18, P.books[1]],
    [x + 26, 15, P.books[5]],
    [x + 25, 16, P.books[7]],
  ];
  let sy = top - 1;
  for (const [bx, bw, col] of stack) {
    c.box(bx, sy - 3, bw, 4, col, P.ink);
    c.hline(bx + 1, bx + bw - 2, sy - 2, "#ffffff30");
    c.vline(bx + bw - 2, sy - 2, sy - 1, "#e8dcc0");
    sy -= 4;
  }
  // upright books on top right
  for (const [bx, bh, col] of [[x + 46, 13, P.books[4]], [x + 50, 11, P.books[2]]] as const) {
    c.box(bx, top - bh, 4, bh, col, P.ink);
    c.vline(bx + 1, top - bh + 1, top - 2, "#ffffff30");
  }
  // pothos pot top-left with vines falling down the left side
  pot(c, x + 2, top - 10, 13, 10);
  vine(c, [x + 4, top - 4], 52, { seed: 31, drift: -0.18, sway: 1.4, litSide: "left" });
  vine(c, [x + 8, top - 3], 40, { seed: 37, drift: -0.08, litSide: "left" });
  vine(c, [x + 12, top - 3], 24, { seed: 41, drift: 0.05, litSide: "left" });
  cluster(c, x + 8, top - 12, 10, 5, 43, 18, "left");
}

function booksRow(
  c: PixelCanvas,
  x0: number,
  yTop: number,
  yBottom: number,
  x1: number,
  r: () => number,
  opts: { leanAt?: number; plantAt?: number; stackAt?: number },
) {
  let x = x0 + 1;
  const maxH = yBottom - yTop - 2;
  let i = 0;
  while (x < x1 - 3) {
    if (opts.plantAt !== undefined && x >= x0 + opts.plantAt && x < x0 + opts.plantAt + 4) {
      // little succulent
      pot(c, x, yBottom - 7, 9, 7);
      cluster(c, x + 4, yBottom - 9, 4, 2, 5, 6);
      x += 11;
      continue;
    }
    if (opts.stackAt !== undefined && x >= x0 + opts.stackAt && x < x0 + opts.stackAt + 4) {
      for (let k = 0; k < 3; k++) {
        const col = P.books[(k * 3 + 2) % P.books.length];
        c.box(x, yBottom - 4 - k * 4, 14 - k, 4, col, P.ink);
        c.hline(x + 1, x + 11 - k, yBottom - 3 - k * 4, "#ffffff28");
      }
      x += 15;
      continue;
    }
    const bw = 3 + Math.floor(r() * 3);
    const bh = Math.max(10, maxH - Math.floor(r() * 7));
    const col = P.books[Math.floor(r() * P.books.length)];
    if (opts.leanAt !== undefined && i === opts.leanAt) {
      // a leaning book
      const pts: Pt[] = [
        [x, yBottom],
        [x + bw, yBottom],
        [x + bw + 6, yBottom - bh + 1],
        [x + 6, yBottom - bh + 1],
      ];
      c.poly(pts, P.ink);
      c.poly(
        [
          [x + 1, yBottom - 1],
          [x + bw - 1, yBottom - 1],
          [x + bw + 5, yBottom - bh + 2],
          [x + 7, yBottom - bh + 2],
        ],
        col,
      );
      x += bw + 7;
      i++;
      continue;
    }
    c.box(x, yBottom - bh, bw, bh, col, P.ink);
    c.vline(x + 1, yBottom - bh + 1, yBottom - 2, "#ffffff30");
    if (bh > 12) {
      c.hline(x + 1, x + bw - 2, yBottom - bh + 3, "#e8d8a8a0");
      c.hline(x + 1, x + bw - 2, yBottom - 4, "#00000040");
    }
    x += bw;
    i++;
  }
}

/** Arcs of string lights hanging from the ceiling; `on` controls bulb colour. */
export function paintStringLights(on: boolean): PixelCanvas {
  const c = new PixelCanvas(W, H);
  for (const arc of STRING_ARCS) {
    const pts = arcPoints(arc);
    for (let i = 1; i < pts.length; i++) c.line(pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1], P.wire);
    c.rect(arc.x0 - 1, arc.y - 1, 3, 3, P.metal.mid);
    c.rect(arc.x1 - 1, arc.y - 1, 3, 3, P.metal.mid);
    for (const b of bulbPositions(arc)) bulb(c, b[0], b[1], on);
  }
  return c;
}

export const STRING_ARCS = [
  { x0: 72, x1: 168, y: 8, sag: 20, bulbs: 9 },
  { x0: 372, x1: 470, y: 8, sag: 20, bulbs: 9 },
];

type Arc = (typeof STRING_ARCS)[number];

function arcY(a: Arc, x: number) {
  const t = (x - a.x0) / (a.x1 - a.x0);
  return a.y + Math.sin(t * Math.PI) * a.sag;
}

function arcPoints(a: Arc): Pt[] {
  const pts: Pt[] = [];
  for (let x = a.x0; x <= a.x1; x++) pts.push([x, Math.round(arcY(a, x))]);
  return pts;
}

export function bulbPositions(a: Arc): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i < a.bulbs; i++) {
    const x = Math.round(a.x0 + ((i + 0.5) * (a.x1 - a.x0)) / a.bulbs);
    out.push([x, Math.round(arcY(a, x)) + 2]);
  }
  return out;
}

function bulb(c: PixelCanvas, x: number, y: number, on: boolean) {
  const p = on ? P.bulbOn : P.bulbOff;
  c.rect(x - 1, y - 2, 3, 2, p.cap);
  c.rect(x - 1, y, 3, 4, p.glass);
  c.px(x - 2, y + 1, p.glass);
  c.px(x + 2, y + 1, p.glass);
  c.px(x - 2, y + 2, p.glass);
  c.px(x + 2, y + 2, p.glass);
  c.px(x, y + 4, p.glass);
  c.px(x, y + 1, p.core);
  c.px(x, y + 2, p.core);
  if (!on) c.px(x + 1, y + 1, "#a89a8a");
}
