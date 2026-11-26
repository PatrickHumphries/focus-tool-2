import { PixelCanvas, bayer, rand, seeded } from "../pixel";
import scene from "../data/scene.json";
import { P } from "./palette";

const W = scene.width;
const H = scene.height;
const FLOOR = scene.floorY;
const WIN = scene.window;

/** Window casing geometry derived from the glass opening. */
export const WINDOW_FRAME = {
  outerX0: WIN.x - 8,
  outerX1: WIN.x + WIN.w + 7,
  outerY0: WIN.y - 10,
  glassY1: WIN.y + WIN.h,
  sillY: WIN.y + WIN.h + 3,
  mullionX: WIN.x + Math.floor(WIN.w / 2) - 1,
};

/** Back wall, side wall, ceiling trim, baseboard, floorboards and the window casing (glass left open). */
export function paintShell(): PixelCanvas {
  const c = new PixelCanvas(W, H);

  // Back wall: soft vertical falloff from ceiling shadow to mid tone.
  c.vgradient(0, 0, W, FLOOR, [P.wall[0], P.wall[2], P.wall[4], P.wall[5], P.wall[5], P.wall[4], P.wall[3]]);
  // Plaster texture: sparse, deterministic speckles.
  for (let y = 8; y < FLOOR - 8; y++)
    for (let x = 0; x < W; x++) {
      const r = rand(x, y, 7);
      if (r < 0.018) c.px(x, y, P.wallSpeck[1] + "70");
      else if (r < 0.04) c.px(x, y, P.wallSpeck[0] + "90");
    }

  // Ceiling line and crown moulding.
  c.rect(0, 0, W, 3, P.ceiling);
  c.hline(0, W - 1, 3, P.trim.dark);
  c.hline(0, W - 1, 4, P.trim.light);
  c.hline(0, W - 1, 5, P.trim.mid);
  c.hline(0, W - 1, 6, P.trim.dark);
  for (let x = 0; x < W; x++) if (bayer(x, 7) < 0.5) c.px(x, 7, P.wall[0]);

  // Left side wall seen at an angle, with a corner shadow.
  c.vgradient(0, 0, 11, H - 30, [P.sideWall[0], P.sideWall[1], P.sideWall[2], P.sideWall[1]]);
  c.vline(11, 0, FLOOR, P.ink);
  c.vline(12, 7, FLOOR - 2, "#00000040");
  c.vline(13, 7, FLOOR - 2, "#00000020");

  // Floor: planks in rows that deepen toward the viewer.
  const rows = [5, 6, 6, 7, 7, 8, 9, 9, 11];
  let y = FLOOR;
  const rr = seeded(42);
  rows.forEach((rh, ri) => {
    let x = -Math.floor(rr() * 60);
    while (x < W) {
      const len = 50 + Math.floor(rr() * 60);
      const tone = P.floor.planks[Math.floor(rr() * P.floor.planks.length)];
      c.rect(Math.max(0, x), y, Math.min(len, W - Math.max(0, x)), rh, tone);
      // grain streaks
      for (let g = 0; g < len / 12; g++) {
        const gx = x + Math.floor(rr() * len);
        const gy = y + 1 + Math.floor(rr() * Math.max(1, rh - 2));
        c.hline(gx, gx + 2 + Math.floor(rr() * 5), gy, P.floor.grain + "aa");
      }
      // seam at plank end
      c.vline(x + len, y, y + rh - 1, P.floor.seam);
      c.px(x + len + 1, y + 1, P.floor.hi + "80");
      x += len + 1;
    }
    c.hline(0, W - 1, y, P.floor.seam);
    for (let xx = 0; xx < W; xx++) if (rand(xx, y, 3) < 0.35) c.px(xx, y + 1, P.floor.hi + "70");
    y += rh;
    void ri;
  });
  // Darken boards near the wall for depth.
  for (let yy = FLOOR; yy < FLOOR + 14; yy++) {
    const t = 1 - (yy - FLOOR) / 14;
    for (let x = 0; x < W; x++) if (bayer(x, yy) < t * 0.9) c.px(x, yy, "#1a0c0640");
  }
  // Left wall floor shadow
  for (let yy = FLOOR; yy < H; yy++) for (let x = 0; x < 30; x++) if (bayer(x, yy) < (1 - x / 30) * 0.6) c.px(x, yy, "#140a0630");

  // Baseboard
  const by = FLOOR - 9;
  c.hline(12, W - 1, by, P.trim.pale);
  c.rect(12, by + 1, W - 12, 6, P.trim.mid);
  c.hline(12, W - 1, by + 1, P.trim.light);
  c.hline(12, W - 1, by + 7, P.trim.dark);
  c.hline(12, W - 1, by + 8, P.ink);
  c.vline(11, by, FLOOR, P.ink);

  paintWindowCasing(c);
  return c;
}

function paintWindowCasing(c: PixelCanvas) {
  const w = P.windowWood;
  const F = WINDOW_FRAME;
  const gx0 = WIN.x;
  const gx1 = WIN.x + WIN.w - 1;
  const gy0 = WIN.y;
  const gy1 = WIN.y + WIN.h - 1;

  // Shadow cast on the wall by the casing.
  c.rect(F.outerX0 + 2, F.outerY0 + 2, F.outerX1 - F.outerX0 + 2, F.sillY - F.outerY0 + 6, "#12091a50");

  // Outer casing
  c.rect(F.outerX0, F.outerY0, F.outerX1 - F.outerX0 + 1, F.sillY - F.outerY0, w.outline);
  c.rect(F.outerX0 + 1, F.outerY0 + 1, F.outerX1 - F.outerX0 - 1, F.sillY - F.outerY0 - 2, w.mid);
  // bevel highlights
  c.hline(F.outerX0 + 1, F.outerX1 - 1, F.outerY0 + 1, w.pale);
  c.vline(F.outerX0 + 1, F.outerY0 + 1, F.sillY - 2, w.light);
  c.vline(F.outerX1 - 1, F.outerY0 + 2, F.sillY - 2, w.dark);
  // inner casing step
  c.rect(gx0 - 4, gy0 - 4, WIN.w + 8, WIN.h + 8, w.outline);
  c.rect(gx0 - 3, gy0 - 3, WIN.w + 6, WIN.h + 6, w.dark);
  c.hline(gx0 - 3, gx1 + 3, gy1 + 3, w.light);
  c.vline(gx1 + 3, gy0 - 3, gy1 + 3, w.light);
  // sash frame directly around glass
  c.rect(gx0 - 2, gy0 - 2, WIN.w + 4, WIN.h + 4, w.mid);
  c.hline(gx0 - 2, gx1 + 2, gy0 - 2, w.light);
  c.vline(gx0 - 2, gy0 - 2, gy1 + 2, w.light);
  c.rect(gx0 - 1, gy0 - 1, WIN.w + 2, WIN.h + 2, w.outline);

  // Open the glass.
  for (let yy = gy0; yy <= gy1; yy++) for (let xx = gx0; xx <= gx1; xx++) c.clear(xx, yy);

  // Mullion and a meeting rail
  const mx = F.mullionX;
  c.rect(mx - 1, gy0, 4, WIN.h, w.outline);
  c.rect(mx, gy0, 2, WIN.h, w.mid);
  c.vline(mx, gy0, gy1, w.light);

  // Faint glass glare (semi-transparent, lets the sky through)
  for (let k = 0; k < 2; k++) {
    const ox = k === 0 ? gx0 + 10 : mx + 14;
    for (let i = 0; i < 26; i++) {
      c.px(ox + i, gy1 - 6 - i, "#ffffff22");
      c.px(ox + i + 1, gy1 - 6 - i, "#ffffff16");
      c.px(ox + i + 6, gy1 - 6 - i, "#ffffff10");
    }
  }

  // Sill (projects past the casing, thick front edge)
  const sy = F.sillY;
  c.rect(F.outerX0 - 4, sy - 1, F.outerX1 - F.outerX0 + 9, 7, w.outline);
  c.rect(F.outerX0 - 3, sy, F.outerX1 - F.outerX0 + 7, 2, w.pale);
  c.rect(F.outerX0 - 3, sy + 2, F.outerX1 - F.outerX0 + 7, 3, w.mid);
  c.hline(F.outerX0 - 3, F.outerX1 + 3, sy + 4, w.dark);
  // sill shadow on wall
  for (let i = 0; i < 4; i++) for (let xx = F.outerX0 - 3; xx <= F.outerX1 + 3; xx++) if (bayer(xx, sy + 6 + i) < 0.6 - i * 0.15) c.px(xx, sy + 6 + i, "#0e061450");
}

/** Wooden blinds, partly lowered so the slats sit across the top of the glass. */
export function paintBlinds(): PixelCanvas {
  const c = new PixelCanvas(W, H);
  const b = P.blinds;
  const F = WINDOW_FRAME;
  const x0 = WIN.x - 3;
  const x1 = WIN.x + WIN.w + 2;
  // headrail
  c.rect(x0 - 2, F.outerY0 + 2, x1 - x0 + 5, 6, P.windowWood.outline);
  c.rect(x0 - 1, F.outerY0 + 3, x1 - x0 + 3, 4, b.mid);
  c.hline(x0 - 1, x1 + 1, F.outerY0 + 3, b.light);
  // slats with gaps that show the sky
  let y = F.outerY0 + 9;
  for (let i = 0; i < 7; i++) {
    c.hline(x0, x1, y, b.light);
    c.hline(x0, x1, y + 1, b.mid);
    c.hline(x0, x1, y + 2, b.shadow);
    for (let x = x0; x <= x1; x += 1) if (rand(x, y, 11) < 0.08) c.px(x, y + 1, b.dark);
    y += 4 - (i > 4 ? 1 : 0);
  }
  // bottom rail
  c.rect(x0 - 1, y, x1 - x0 + 3, 3, P.windowWood.outline);
  c.hline(x0, x1, y + 1, b.light);
  // ladder strings
  for (const lx of [x0 + 18, x1 - 18]) for (let yy = F.outerY0 + 8; yy < y; yy++) if (yy % 4 !== 0) c.px(lx, yy, "#e8d8c060");
  // pull cord with tassel
  const cx = x1 - 6;
  c.vline(cx, y + 2, y + 30, "#d8c8b0");
  c.rect(cx - 1, y + 31, 3, 4, "#c4a070");
  c.px(cx, y + 35, "#8a6a40");
  return c;
}

/** Bordered rug in gentle perspective. */
export function paintRug(): PixelCanvas {
  const c = new PixelCanvas(W, H);
  const r = P.rug;
  const top = 214;
  const bot = 250;
  const pts = (inset: number): [number, number][] => [
    [158 + inset * 1.15, top + inset],
    [322 - inset * 1.15, top + inset],
    [334 - inset * 1.15, bot - inset],
    [146 + inset * 1.15, bot - inset],
  ];
  // contact shadow
  c.poly(
    [
      [146, bot],
      [334, bot],
      [336, bot + 2],
      [144, bot + 2],
    ],
    "#14081040",
  );
  c.poly(pts(0), r.outline);
  c.poly(pts(1), r.border);
  c.poly(pts(4), r.line);
  c.poly(pts(5), r.field);
  // Diamond lattice in the field
  for (let y = top + 6; y < bot - 5; y++)
    for (let x = 140; x < 340; x++) {
      if (!c.alpha(x, y)) continue;
      const cur = c.get(x, y);
      if (cur[0] !== 0x3f || cur[1] !== 0x34) continue;
      const u = (x + (y - top) * 1.6) % 14;
      const v = (x - (y - top) * 1.6 + 1400) % 14;
      if (u < 1 || v < 1) c.px(x, y, r.pattern);
      else if (bayer(x, y) < 0.08) c.px(x, y, r.fieldLight);
    }
  // inner thin line
  const inner = pts(9);
  for (let i = 0; i < 4; i++) {
    const a = inner[i];
    const b = inner[(i + 1) % 4];
    c.line(a[0], a[1], b[0], b[1], "#9a7a6a");
  }
  // light front lip
  c.hline(147, 333, bot - 1, "#2a2042");
  return c;
}

/** A seamlessly repeating strip of floorboards for extending the floor on tall screens. */
export function paintFloorTile(): PixelCanvas {
  const w = W;
  const h = 60;
  const c = new PixelCanvas(w, h);
  const rr = seeded(77);
  for (let row = 0; row < 6; row++) {
    const y = row * 10;
    let x = -Math.floor(rr() * 70);
    while (x < w) {
      const len = 55 + Math.floor(rr() * 70);
      const tone = P.floor.planks[Math.floor(rr() * P.floor.planks.length)];
      for (let xx = Math.max(0, x); xx < Math.min(w, x + len); xx++) for (let yy = y; yy < y + 10; yy++) c.set(xx, yy, tone);
      for (let g = 0; g < len / 12; g++) {
        const gx = x + Math.floor(rr() * len);
        const gy = y + 2 + Math.floor(rr() * 6);
        for (let k = 0; k < 3 + Math.floor(rr() * 4); k++) if (gx + k >= 0 && gx + k < w) c.px(gx + k, gy, P.floor.grain + "aa");
      }
      if (x + len < w) for (let yy = y; yy < y + 10; yy++) c.set(x + len, yy, P.floor.seam);
      x += len + 1;
    }
    for (let xx = 0; xx < w; xx++) {
      c.set(xx, y, P.floor.seam);
      if (rand(xx, y, 3) < 0.35) c.px(xx, y + 1, P.floor.hi + "70");
    }
  }
  return c;
}
