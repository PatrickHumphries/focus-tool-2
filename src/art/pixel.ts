/**
 * A tiny, dependency-free pixel painter.
 *
 * Every piece of Lamplit artwork (room layers in scripts/generate-art.ts and the
 * character frames rendered in the browser) is drawn through this class, so the
 * same code produces identical pixels in Node and in the browser.
 */

export type RGBA = [number, number, number, number];
export type Color = string | RGBA;
export type Pt = [number, number];

const colorCache = new Map<string, RGBA>();

export function rgba(c: Color): RGBA {
  if (typeof c !== "string") return c;
  const hit = colorCache.get(c);
  if (hit) return hit;
  let h = c.replace("#", "");
  if (h.length === 3) h = h.split("").map((x) => x + x).join("");
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  const a = h.length >= 8 ? parseInt(h.slice(6, 8), 16) : 255;
  const out: RGBA = [r, g, b, a];
  colorCache.set(c, out);
  return out;
}

export function hex(c: RGBA): string {
  return "#" + c.slice(0, 3).map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");
}

/** Linear mix of two colours, t=0 → a, t=1 → b. */
export function mix(a: Color, b: Color, t: number): string {
  const A = rgba(a);
  const B = rgba(b);
  return hex([A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t, 255]);
}

const BAYER4 = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];

/** Ordered-dither threshold in [0,1) for a pixel. */
export function bayer(x: number, y: number): number {
  return (BAYER4[((y % 4) + 4) % 4][((x % 4) + 4) % 4] + 0.5) / 16;
}

/** Deterministic hash-based random in [0,1) so art is reproducible. */
export function rand(x: number, y: number, seed = 0): number {
  let h = (x * 374761393 + y * 668265263 + seed * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

export function seeded(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export class PixelCanvas {
  readonly w: number;
  readonly h: number;
  readonly data: Uint8ClampedArray;

  constructor(w: number, h: number) {
    this.w = w;
    this.h = h;
    this.data = new Uint8ClampedArray(w * h * 4);
  }

  inside(x: number, y: number) {
    return x >= 0 && y >= 0 && x < this.w && y < this.h;
  }

  get(x: number, y: number): RGBA {
    if (!this.inside(x, y)) return [0, 0, 0, 0];
    const i = (y * this.w + x) * 4;
    return [this.data[i], this.data[i + 1], this.data[i + 2], this.data[i + 3]];
  }

  alpha(x: number, y: number): number {
    if (!this.inside(x, y)) return 0;
    return this.data[(y * this.w + x) * 4 + 3];
  }

  /** Set a pixel, alpha-compositing over what is there. */
  px(x: number, y: number, c: Color) {
    x = Math.round(x);
    y = Math.round(y);
    if (!this.inside(x, y)) return;
    const [r, g, b, a] = rgba(c);
    const i = (y * this.w + x) * 4;
    if (a >= 255) {
      this.data[i] = r;
      this.data[i + 1] = g;
      this.data[i + 2] = b;
      this.data[i + 3] = 255;
      return;
    }
    if (a <= 0) return;
    const da = this.data[i + 3] / 255;
    const sa = a / 255;
    const oa = sa + da * (1 - sa);
    this.data[i] = (r * sa + this.data[i] * da * (1 - sa)) / oa;
    this.data[i + 1] = (g * sa + this.data[i + 1] * da * (1 - sa)) / oa;
    this.data[i + 2] = (b * sa + this.data[i + 2] * da * (1 - sa)) / oa;
    this.data[i + 3] = oa * 255;
  }

  /** Overwrite a pixel (including alpha) without blending. */
  set(x: number, y: number, c: Color) {
    x = Math.round(x);
    y = Math.round(y);
    if (!this.inside(x, y)) return;
    const [r, g, b, a] = rgba(c);
    const i = (y * this.w + x) * 4;
    this.data[i] = r;
    this.data[i + 1] = g;
    this.data[i + 2] = b;
    this.data[i + 3] = a;
  }

  clear(x: number, y: number) {
    this.set(x, y, [0, 0, 0, 0]);
  }

  /** Only paint where something is already drawn. */
  pxOnto(x: number, y: number, c: Color) {
    if (this.alpha(Math.round(x), Math.round(y)) > 0) this.px(x, y, c);
  }

  rect(x: number, y: number, w: number, h: number, c: Color) {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.px(x + i, y + j, c);
  }

  /** Rectangle with a 1px border. */
  box(x: number, y: number, w: number, h: number, fill: Color, border: Color) {
    this.rect(x, y, w, h, border);
    this.rect(x + 1, y + 1, w - 2, h - 2, fill);
  }

  hline(x0: number, x1: number, y: number, c: Color) {
    const a = Math.min(x0, x1);
    const b = Math.max(x0, x1);
    for (let x = a; x <= b; x++) this.px(x, y, c);
  }

  vline(x: number, y0: number, y1: number, c: Color) {
    const a = Math.min(y0, y1);
    const b = Math.max(y0, y1);
    for (let y = a; y <= b; y++) this.px(x, y, c);
  }

  line(x0: number, y0: number, x1: number, y1: number, c: Color) {
    x0 = Math.round(x0);
    y0 = Math.round(y0);
    x1 = Math.round(x1);
    y1 = Math.round(y1);
    const dx = Math.abs(x1 - x0);
    const dy = -Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1;
    const sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    for (;;) {
      this.px(x0, y0, c);
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) {
        err += dy;
        x0 += sx;
      }
      if (e2 <= dx) {
        err += dx;
        y0 += sy;
      }
    }
  }

  /** Filled disc. */
  disc(cx: number, cy: number, r: number, c: Color) {
    const rr = r * r + r * 0.8;
    for (let y = Math.floor(cy - r - 1); y <= Math.ceil(cy + r + 1); y++)
      for (let x = Math.floor(cx - r - 1); x <= Math.ceil(cx + r + 1); x++) {
        const dx = x - cx;
        const dy = y - cy;
        if (dx * dx + dy * dy <= rr) this.px(x, y, c);
      }
  }

  ellipse(cx: number, cy: number, rx: number, ry: number, c: Color) {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++)
      for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
        const dx = (x - cx) / (rx + 0.5);
        const dy = (y - cy) / (ry + 0.5);
        if (dx * dx + dy * dy <= 1) this.px(x, y, c);
      }
  }

  /** Thick stroke made by stamping discs along a segment. */
  stroke(a: Pt, b: Pt, r: number, c: Color) {
    const steps = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) * 2));
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const x = a[0] + (b[0] - a[0]) * t;
      const y = a[1] + (b[1] - a[1]) * t;
      if (r <= 0.5) this.px(x, y, c);
      else this.disc(x, y, r, c);
    }
  }

  /** Scanline polygon fill (even-odd). */
  poly(pts: Pt[], c: Color) {
    let minY = Infinity;
    let maxY = -Infinity;
    for (const p of pts) {
      minY = Math.min(minY, p[1]);
      maxY = Math.max(maxY, p[1]);
    }
    for (let y = Math.floor(minY); y <= Math.ceil(maxY); y++) {
      const yc = y + 0.5;
      const xs: number[] = [];
      for (let i = 0; i < pts.length; i++) {
        const [x0, y0] = pts[i];
        const [x1, y1] = pts[(i + 1) % pts.length];
        if ((y0 <= yc && y1 > yc) || (y1 <= yc && y0 > yc)) {
          xs.push(x0 + ((yc - y0) / (y1 - y0)) * (x1 - x0));
        }
      }
      xs.sort((a, b) => a - b);
      for (let k = 0; k + 1 < xs.length; k += 2) {
        for (let x = Math.round(xs[k]); x < Math.round(xs[k + 1]); x++) this.px(x, y, c);
      }
    }
  }

  /** Vertical gradient across colour stops, quantised with ordered dithering. */
  vgradient(x: number, y: number, w: number, h: number, stops: Color[]) {
    for (let j = 0; j < h; j++) {
      const t = h <= 1 ? 0 : (j / (h - 1)) * (stops.length - 1);
      const i0 = Math.min(stops.length - 2, Math.floor(t));
      const f = t - i0;
      for (let i = 0; i < w; i++) {
        const pick = f > bayer(x + i, y + j) ? stops[i0 + 1] : stops[i0];
        this.px(x + i, y + j, pick);
      }
    }
  }

  /** Draw a 1px outline around everything opaque in this canvas. */
  outline(c: Color, opts: { diagonal?: boolean; onlyBelow?: number } = {}) {
    const src = new Uint8Array(this.w * this.h);
    for (let i = 0; i < this.w * this.h; i++) src[i] = this.data[i * 4 + 3] > 0 ? 1 : 0;
    const on = (x: number, y: number) => x >= 0 && y >= 0 && x < this.w && y < this.h && src[y * this.w + x] === 1;
    for (let y = 0; y < this.h; y++)
      for (let x = 0; x < this.w; x++) {
        if (on(x, y)) continue;
        if (opts.onlyBelow !== undefined && y < opts.onlyBelow) continue;
        let n = on(x - 1, y) || on(x + 1, y) || on(x, y - 1) || on(x, y + 1);
        if (!n && opts.diagonal) n = on(x - 1, y - 1) || on(x + 1, y - 1) || on(x - 1, y + 1) || on(x + 1, y + 1);
        if (n) this.set(x, y, c);
      }
  }

  /** Composite another canvas onto this one. */
  blit(src: PixelCanvas, dx: number, dy: number, opts: { flipX?: boolean; rot90?: boolean } = {}) {
    for (let y = 0; y < src.h; y++)
      for (let x = 0; x < src.w; x++) {
        const i = (y * src.w + x) * 4;
        const a = src.data[i + 3];
        if (!a) continue;
        let tx = opts.flipX ? src.w - 1 - x : x;
        let ty = y;
        if (opts.rot90) {
          // rotate 90° clockwise: (x, y) -> (h-1-y, x)
          const ox = tx;
          tx = src.h - 1 - ty;
          ty = ox;
        }
        this.px(dx + tx, dy + ty, [src.data[i], src.data[i + 1], src.data[i + 2], a]);
      }
  }

  /** Erase pixels where the predicate returns true. */
  erase(pred: (x: number, y: number) => boolean) {
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) if (pred(x, y)) this.clear(x, y);
  }

  /** Bounding box of opaque pixels, or null when empty. */
  bounds(): { x: number; y: number; w: number; h: number } | null {
    let x0 = this.w;
    let y0 = this.h;
    let x1 = -1;
    let y1 = -1;
    for (let y = 0; y < this.h; y++)
      for (let x = 0; x < this.w; x++)
        if (this.data[(y * this.w + x) * 4 + 3]) {
          if (x < x0) x0 = x;
          if (y < y0) y0 = y;
          if (x > x1) x1 = x;
          if (y > y1) y1 = y;
        }
    if (x1 < 0) return null;
    return { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
  }

  crop(x: number, y: number, w: number, h: number): PixelCanvas {
    const out = new PixelCanvas(w, h);
    for (let j = 0; j < h; j++)
      for (let i = 0; i < w; i++) {
        if (!this.inside(x + i, y + j)) continue;
        const s = ((y + j) * this.w + x + i) * 4;
        const d = (j * w + i) * 4;
        out.data[d] = this.data[s];
        out.data[d + 1] = this.data[s + 1];
        out.data[d + 2] = this.data[s + 2];
        out.data[d + 3] = this.data[s + 3];
      }
    return out;
  }

  clone(): PixelCanvas {
    const out = new PixelCanvas(this.w, this.h);
    out.data.set(this.data);
    return out;
  }

  /**
   * Paint a sprite from an ASCII map. Each character maps to a colour in `key`;
   * '.' and ' ' are transparent.
   */
  sprite(rows: readonly string[], key: Record<string, Color | undefined>, dx: number, dy: number, flipX = false) {
    for (let y = 0; y < rows.length; y++) {
      const row = rows[y];
      for (let x = 0; x < row.length; x++) {
        const ch = row[x];
        if (ch === "." || ch === " ") continue;
        const c = key[ch];
        if (!c) continue;
        this.px(dx + (flipX ? row.length - 1 - x : x), dy + y, c);
      }
    }
  }
}

/**
 * Adds a one-pixel warm rim light on edges that face a light source.
 * `light` is in the canvas's own coordinates.
 */
export function rimLight(
  cv: PixelCanvas,
  light: Pt,
  color: Color,
  opts: { maxDist: number; strength?: number; region?: { x: number; y: number; w: number; h: number } } ,
): PixelCanvas {
  const out = new PixelCanvas(cv.w, cv.h);
  const [lr, lg, lb] = rgba(color);
  const strength = opts.strength ?? 1;
  const r = opts.region ?? { x: 0, y: 0, w: cv.w, h: cv.h };
  for (let y = r.y; y < r.y + r.h; y++)
    for (let x = r.x; x < r.x + r.w; x++) {
      if (!cv.alpha(x, y)) continue;
      const dx = light[0] - x;
      const dy = light[1] - y;
      const d = Math.hypot(dx, dy);
      if (d > opts.maxDist || d < 1) continue;
      const sx = Math.round(dx / d);
      const sy = Math.round(dy / d);
      // Edge facing the light: the neighbour toward the light is empty.
      if (cv.alpha(x + sx, y + sy) > 0 && cv.alpha(x + Math.sign(dx), y) > 0) continue;
      const fall = Math.pow(1 - d / opts.maxDist, 1.2) * strength;
      if (fall <= bayer(x, y) * 0.6) continue;
      out.set(x, y, [lr, lg, lb, Math.min(255, Math.round(150 * fall + 60))]);
    }
  return out;
}
