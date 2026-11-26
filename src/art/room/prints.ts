import { PixelCanvas, bayer, seeded } from "../pixel";
import scene from "../data/scene.json";
import { P } from "./palette";
import { leaf } from "./foliage";

const W = scene.width;
const H = scene.height;

type Art = (c: PixelCanvas, x: number, y: number, w: number, h: number) => void;

/** Frame slots on the wall (outer bounds). */
export const PRINT_SLOTS = [
  { x: 136, y: 68, w: 38, h: 50, frame: "#2a1a14", mat: "#e6d6bc" },
  { x: 306, y: 100, w: 28, h: 40, frame: "#1c1424", mat: "#d8ccc0" },
  { x: 416, y: 74, w: 46, h: 58, frame: "#3a2416", mat: "#ecdcc0" },
];

function frame(c: PixelCanvas, slot: (typeof PRINT_SLOTS)[number], art: Art) {
  const { x, y, w, h } = slot;
  c.rect(x + 2, y + 3, w, h, "#0a051050");
  c.rect(x, y, w, h, P.ink);
  c.rect(x + 1, y + 1, w - 2, h - 2, slot.frame);
  c.hline(x + 1, x + w - 2, y + 1, "#ffffff28");
  c.vline(x + 1, y + 1, y + h - 2, "#ffffff18");
  c.rect(x + 3, y + 3, w - 6, h - 6, slot.mat);
  c.rect(x + 5, y + 5, w - 10, h - 10, P.ink);
  art(c, x + 6, y + 6, w - 12, h - 12);
}

/* ---------- set 1: dusk peaks ---------- */
const mountain: Art = (c, x, y, w, h) => {
  c.vgradient(x, y, w, h, ["#3a2c6a", "#5a3a84", "#8a4a8e", "#c4648a"]);
  const r = seeded(4);
  for (let i = 0; i < 8; i++) c.px(x + Math.floor(r() * w), y + Math.floor(r() * h * 0.4), "#f4e8ff");
  const peak = [x + Math.floor(w * 0.55), y + Math.floor(h * 0.3)] as const;
  for (let yy = peak[1]; yy < y + h; yy++) {
    const d = yy - peak[1];
    const l = Math.round(peak[0] - d * 0.9);
    const rr = Math.round(peak[0] + d * 0.75);
    c.hline(Math.max(x, l), Math.min(x + w - 1, rr), yy, d < 7 ? "#efe6f4" : "#7a6aa6");
    if (d >= 7) c.hline(Math.max(x, peak[0]), Math.min(x + w - 1, rr), yy, "#5a4a86");
    else c.hline(Math.max(x, peak[0] + 1), Math.min(x + w - 1, rr), yy, "#bcb0d8");
  }
  for (let yy = y + Math.floor(h * 0.7); yy < y + h; yy++)
    for (let xx = x; xx < x + w; xx++) if (yy > y + h * 0.7 + Math.sin(xx / 4) * 2) c.px(xx, yy, "#2e2450");
};

const moonSea: Art = (c, x, y, w, h) => {
  c.vgradient(x, y, w, Math.floor(h * 0.6), ["#141a3c", "#22285a", "#33367a"]);
  c.rect(x, y + Math.floor(h * 0.6), w, h - Math.floor(h * 0.6), "#1a2050");
  const mx = x + Math.floor(w / 2);
  const my = y + Math.floor(h * 0.3);
  c.disc(mx, my, 5, "#f6eccc");
  c.disc(mx + 3, my - 2, 4, "#22285a");
  for (let i = 0; i < 6; i++) {
    const yy = y + Math.floor(h * 0.6) + 2 + i * 2;
    c.hline(mx - 4 + i, mx + 3 - i, yy, "#e8dcb4");
  }
  c.hline(x, x + w - 1, y + Math.floor(h * 0.6), "#5a64a0");
};

const FOX = [
  "........o.o.......",
  "........oooo......",
  ".......ooooo......",
  "......oooooo......",
  ".....ooooooo......",
  ".....oooooooo.....",
  "....ooooooooo.....",
  "....oooooooooo....",
  "....ooooooooooo..o",
  "...oooooooooooooo.",
  "...ooooooooooooo..",
];

const foxSun: Art = (c, x, y, w, h) => {
  c.vgradient(x, y, w, h, ["#f4b860", "#f09048", "#e06a3a", "#c4503a"]);
  c.disc(x + Math.floor(w / 2), y + Math.floor(h * 0.48), 11, "#ffd88a");
  c.disc(x + Math.floor(w / 2), y + Math.floor(h * 0.48), 9, "#ffe6a8");
  for (let xx = x; xx < x + w; xx++) {
    const top = Math.round(y + h * 0.66 + Math.sin((xx - x) / 7) * 3 - (xx - x) * 0.12);
    c.vline(xx, top, y + h - 1, "#2a1626");
  }
  c.sprite(FOX, { o: "#2a1626" }, x + Math.floor(w / 2) - 10, y + Math.floor(h * 0.66) - 12);
};

/* ---------- set 2: greenhouse ---------- */
const monstera: Art = (c, x, y, w, h) => {
  c.rect(x, y, w, h, "#e9dcc2");
  for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) if (bayer(xx, yy) < 0.06) c.px(xx, yy, "#d8c8a8");
  const cx = x + Math.floor(w / 2);
  const cy = y + Math.floor(h * 0.45);
  c.ellipse(cx, cy, w * 0.38, h * 0.3, "#2f6a3a");
  c.ellipse(cx - 1, cy - 1, w * 0.34, h * 0.26, "#3f8a48");
  // splits
  for (let i = -2; i <= 2; i++) c.line(cx, cy, cx + i * 5 - (i < 0 ? 2 : -2), cy - 10 + Math.abs(i) * 3, "#e9dcc2");
  c.line(cx, cy - 8, cx, y + h - 3, "#2a5030");
  c.vline(cx, cy - 8, cy + 6, "#7ab062");
};

const cactus: Art = (c, x, y, w, h) => {
  c.rect(x, y, w, h, "#d88a5a");
  c.rect(x, y + h - 8, w, 8, "#b4643e");
  const cx = x + Math.floor(w / 2);
  c.rect(cx - 3, y + 6, 6, h - 16, "#3c7a4a");
  c.vline(cx - 2, y + 7, y + h - 11, "#62a066");
  c.rect(cx - 8, y + 12, 4, 3, "#3c7a4a");
  c.rect(cx - 8, y + 8, 3, 6, "#3c7a4a");
  c.rect(cx + 3, y + 16, 5, 3, "#3c7a4a");
  c.rect(cx + 6, y + 11, 3, 7, "#3c7a4a");
  c.px(cx, y + 5, "#f2a0b0");
  c.rect(cx - 6, y + h - 11, 12, 6, "#8a3a2a");
  c.hline(cx - 6, cx + 5, y + h - 11, "#c46a4a");
};

const ferns: Art = (c, x, y, w, h) => {
  c.rect(x, y, w, h, "#c8d4b0");
  for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) if (bayer(xx, yy) < 0.08) c.px(xx, yy, "#b4c49a");
  for (const [sx, len, s] of [[x + 8, h - 6, 1], [x + Math.floor(w / 2), h - 4, 2], [x + w - 9, h - 8, 3]] as const) {
    const r = seeded(s);
    for (let i = 0; i < len; i++) {
      const yy = y + h - 2 - i;
      const xx = sx + Math.round(Math.sin(i / 9 + s) * 2);
      c.px(xx, yy, "#2c5a32");
      if (i % 3 === 0 && i > 2) {
        const fl = Math.max(1, Math.round((len - i) / 5));
        c.hline(xx - fl, xx - 1, yy - 1, r() > 0.5 ? "#3d7a40" : "#4c8a46");
        c.hline(xx + 1, xx + fl, yy - 1, "#3d7a40");
      }
    }
  }
  leaf(c, x + 4, y + 3, 2, false);
};

/* ---------- set 3: harbor nights ---------- */
const lighthouse: Art = (c, x, y, w, h) => {
  c.vgradient(x, y, w, h, ["#101838", "#1c2a52", "#2a3a68"]);
  const lx = x + Math.floor(w * 0.6);
  // beam
  for (let i = 0; i < w; i++) {
    const spread = Math.floor(i * 0.25);
    for (let k = -spread; k <= spread; k++) if (bayer(lx - i, y + 10 + k) < 0.45) c.px(lx - i, y + 10 + k, "#f8e8a050");
  }
  c.rect(lx - 2, y + 9, 5, 3, "#ffe8a0");
  c.rect(lx - 3, y + 7, 7, 2, "#3a2a2a");
  c.poly(
    [
      [lx - 3, y + 12],
      [lx + 3, y + 12],
      [lx + 5, y + h - 8],
      [lx - 5, y + h - 8],
    ],
    "#e8e0e8",
  );
  for (let k = 0; k < 3; k++) c.rect(lx - 4 + k, y + 18 + k * 8, 9 - k * 2, 3, "#c0484a");
  c.rect(x, y + h - 8, w, 8, "#1a2244");
  c.rect(x + 2, y + h - 10, w - 4, 3, "#2a2a38");
};

const sailboat: Art = (c, x, y, w, h) => {
  c.vgradient(x, y, w, Math.floor(h * 0.65), ["#5a3a7a", "#c0587a", "#f0a060"]);
  c.rect(x, y + Math.floor(h * 0.65), w, h - Math.floor(h * 0.65), "#3a3a6a");
  const bx = x + Math.floor(w / 2);
  const wy = y + Math.floor(h * 0.65);
  c.vline(bx, wy - 18, wy - 2, "#2a1a2a");
  c.poly(
    [
      [bx + 1, wy - 18],
      [bx + 1, wy - 4],
      [bx + 8, wy - 4],
    ],
    "#f4ead8",
  );
  c.poly(
    [
      [bx - 1, wy - 14],
      [bx - 1, wy - 4],
      [bx - 6, wy - 4],
    ],
    "#e4d4c0",
  );
  c.rect(bx - 7, wy - 3, 16, 2, "#2a1a2a");
  for (let i = 0; i < 4; i++) c.hline(x + 2 + i * 3, x + 6 + i * 3, wy + 3 + i * 2, "#f0a06080");
};

const skyline: Art = (c, x, y, w, h) => {
  c.vgradient(x, y, w, h, ["#0e1230", "#1a1e48", "#3a2a5a"]);
  const r = seeded(12);
  let bx = x;
  while (bx < x + w) {
    const bw = 4 + Math.floor(r() * 5);
    const bh = 12 + Math.floor(r() * (h * 0.5));
    c.rect(bx, y + h - 10 - bh, bw, bh, "#151634");
    for (let wy = y + h - 8 - bh; wy < y + h - 12; wy += 3)
      for (let wx = bx + 1; wx < bx + bw - 1; wx += 2) if (r() < 0.35) c.px(wx, wy, "#ffd87a");
    bx += bw + 1;
  }
  c.rect(x, y + h - 10, w, 10, "#101538");
  for (let i = 0; i < 12; i++) c.hline(x + Math.floor(r() * w), x + Math.floor(r() * w) + 2, y + h - 8 + Math.floor(r() * 8), "#ffd87a60");
  c.disc(x + 7, y + 7, 3, "#f4ecd0");
};

const SETS: Record<string, Art[]> = {
  "dusk-peaks": [mountain, moonSea, foxSun],
  greenhouse: [monstera, cactus, ferns],
  harbor: [lighthouse, sailboat, skyline],
};

export function paintPrints(set: string): PixelCanvas {
  const c = new PixelCanvas(W, H);
  const arts = SETS[set];
  if (!arts) throw new Error(`Unknown print set ${set}`);
  PRINT_SLOTS.forEach((slot, i) => frame(c, slot, arts[i]));
  return c;
}
