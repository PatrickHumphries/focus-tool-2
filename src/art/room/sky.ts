import { PixelCanvas, bayer, rand, seeded } from "../pixel";
import scene from "../data/scene.json";

const W = scene.width;
const H = scene.height;
const WIN = scene.window;

type SkyPalette = {
  stops: string[];
  far: string;
  mid: string;
  near: string;
  cloudDark: string;
  cloudLit: string;
  sun?: { color: string; glow: string; x: number; y: number; r: number };
  moon?: { x: number; y: number };
  stars: boolean;
};

const SUNSET: SkyPalette = {
  stops: ["#2c2160", "#41286f", "#5e2f7c", "#86357f", "#b2437a", "#d65a63", "#ec7a4c", "#f79e48", "#ffc363"],
  far: "#8c4a86",
  mid: "#4e2c63",
  near: "#22173a",
  cloudDark: "#6a2f6e",
  cloudLit: "#f08a6a",
  sun: { color: "#ffe6a0", glow: "#ffcf7a", x: 266, y: 120, r: 6 },
  stars: false,
};

const NIGHT: SkyPalette = {
  stops: ["#070a1f", "#0b1030", "#11173d", "#18204b", "#212a5a", "#2c3468", "#383d74"],
  far: "#2a2c5a",
  mid: "#181a3c",
  near: "#0c0c22",
  cloudDark: "#1d2148",
  cloudLit: "#3a4a8a",
  moon: { x: 222, y: 84 },
  stars: true,
};

function pine(c: PixelCanvas, x: number, base: number, h: number, color: string, edge?: string) {
  // tiered evergreen: stacked triangles with ragged edges
  const tiers = Math.max(3, Math.round(h / 7));
  for (let t = 0; t < tiers; t++) {
    const ty = base - h + (t * h) / tiers;
    const th = h / tiers + 4;
    const tw = 2 + ((t + 1) / tiers) * (h * 0.32);
    for (let j = 0; j < th; j++) {
      const half = (j / th) * tw;
      const jag = rand(x + t, j, 5) < 0.3 ? 1 : 0;
      c.hline(Math.round(x - half - jag), Math.round(x + half + jag), Math.round(ty + j), color);
    }
  }
  c.vline(Math.round(x), base - 3, base + 6, color);
  c.px(x, base - h - 1, color);
  if (edge) {
    // rim of sky light on the left edges
    for (let yy = base - h; yy < base; yy++) {
      for (let xx = Math.round(x - h); xx <= x; xx++) {
        if (c.get(xx, yy)[3] && !c.get(xx - 1, yy)[3]) {
          c.px(xx, yy, edge);
          break;
        }
      }
    }
  }
}

function ridge(c: PixelCanvas, baseY: number, amp: number, color: string, seed: number) {
  for (let x = WIN.x - 4; x < WIN.x + WIN.w + 4; x++) {
    const h = Math.sin(x / 13 + seed) * amp + Math.sin(x / 5.3 + seed * 2) * amp * 0.35;
    c.vline(x, Math.round(baseY - h), WIN.y + WIN.h + 4, color);
  }
}

function paintSky(p: SkyPalette, seed: number): PixelCanvas {
  const c = new PixelCanvas(W, H);
  const x0 = WIN.x - 4;
  const y0 = WIN.y - 4;
  const w = WIN.w + 8;
  const h = WIN.h + 8;
  c.vgradient(x0, y0, w, h - 18, p.stops);
  c.rect(x0, y0 + h - 18, w, 18, p.stops[p.stops.length - 1]);

  if (p.stars) {
    const r = seeded(seed);
    for (let i = 0; i < 46; i++) {
      const sx = x0 + Math.floor(r() * w);
      const sy = y0 + Math.floor(r() * (h * 0.6));
      const big = r() < 0.15;
      c.px(sx, sy, big ? "#fff6d8" : "#c8c8f0" + (r() < 0.5 ? "a0" : "ff"));
      if (big) {
        c.px(sx - 1, sy, "#fff6d860");
        c.px(sx + 1, sy, "#fff6d860");
        c.px(sx, sy - 1, "#fff6d860");
        c.px(sx, sy + 1, "#fff6d860");
      }
    }
  }
  if (p.moon) {
    const { x, y } = p.moon;
    c.disc(x, y, 12, "#2c3468a0");
    c.disc(x, y, 9, "#3a4480a0");
    c.disc(x, y, 6, "#f4ecd0");
    c.disc(x + 3, y - 2, 5, p.stops[1]);
    c.px(x - 3, y + 1, "#d8ccaa");
    c.px(x - 2, y + 3, "#d8ccaa");
  }
  if (p.sun) {
    const s = p.sun;
    for (let rr = s.r + 18; rr > s.r; rr -= 3) {
      const t = (rr - s.r) / 18;
      for (let yy = s.y - rr; yy <= s.y + rr; yy++)
        for (let xx = s.x - rr; xx <= s.x + rr; xx++) {
          const d = Math.hypot(xx - s.x, (yy - s.y) * 1.4);
          if (d <= rr && bayer(xx, yy) > t) c.px(xx, yy, s.glow + "50");
        }
    }
    c.disc(s.x, s.y, s.r, s.color);
    c.disc(s.x - 1, s.y - 1, s.r - 2, "#fff3cc");
  }

  // Wispy clouds: long horizontal streaks with lit undersides.
  const r = seeded(seed + 9);
  for (let i = 0; i < 6; i++) {
    const cy = y0 + 10 + Math.floor(r() * (h * 0.45));
    const cx = x0 + Math.floor(r() * w);
    const len = 18 + Math.floor(r() * 30);
    for (let k = 0; k < 3; k++) {
      const yy = cy + k;
      const inset = k === 1 ? 0 : 4 + k * 2;
      c.hline(cx + inset - Math.floor(len / 2), cx - inset + Math.floor(len / 2), yy, k === 2 ? p.cloudLit + "c0" : p.cloudDark + "d0");
    }
    c.hline(cx - Math.floor(len / 4), cx + Math.floor(len / 5), cy - 1, p.cloudDark + "b0");
  }

  // Three depths of evergreens.
  ridge(c, WIN.y + WIN.h - 18, 4, p.far, seed);
  const rf = seeded(seed + 1);
  for (let x = WIN.x - 2; x < WIN.x + WIN.w + 4; x += 6 + Math.floor(rf() * 5)) pine(c, x, WIN.y + WIN.h - 14, 10 + Math.floor(rf() * 8), p.far);
  ridge(c, WIN.y + WIN.h - 9, 3, p.mid, seed + 3);
  const rm = seeded(seed + 2);
  for (let x = WIN.x; x < WIN.x + WIN.w + 6; x += 9 + Math.floor(rm() * 8)) pine(c, x, WIN.y + WIN.h - 6, 18 + Math.floor(rm() * 10), p.mid);
  // tall near trees framing the view
  const near: [number, number][] = [
    [WIN.x + 8, 50],
    [WIN.x + 22, 38],
    [WIN.x + 72, 30],
    [WIN.x + 86, 46],
    [WIN.x + 100, 54],
  ];
  for (const [nx, nh] of near) pine(c, nx, WIN.y + WIN.h + 2, nh, p.near, p.sun ? "#5a2f58" : "#20224a");
  c.rect(x0, WIN.y + WIN.h - 2, w, 6, p.near);
  return c;
}

export const paintSunset = () => paintSky(SUNSET, 3);
export const paintNight = () => paintSky(NIGHT, 5);
