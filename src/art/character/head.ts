import { PixelCanvas, bayer, mix, rand } from "../pixel";
import { APPEARANCE_OPTIONS as O, ramp, type Appearance, type Ramp4 } from "./appearance";

/**
 * Head base in profile, facing left. One shared grid that every hairstyle,
 * cap, headphone, glasses and facial-hair layer is fitted against.
 *
 * Keys: o outline, s skin, d shadow, l light, e eye, b brow, r ear inner, k cheek, m mouth.
 */
export const HEAD = [
  ".........oooooooo.........",
  ".......oolllsssssoo.......",
  "......ollsssssssssdoo.....",
  ".....olssssssssssssddo....",
  "....olssssssssssssssddo...",
  "....olsssssssssssssssddo..",
  "...olssssssssssssssssddo..",
  "...olsssssssssssssssssddo.",
  "...olsssssssssssssssssddo.",
  "...olsssssssssssssssssddo.",
  "..olsbbbsssssssooossssddo.",
  "..olssssssssssorroosssddo.",
  "..olseessssssorrrrossddo..",
  ".olsseessssssorrrossdddo..",
  "olssssssssssssoooossddo...",
  "olssssssssssssssssssddo...",
  ".ooosssskkssssssssdddo....",
  "...osssssssssssssdddo.....",
  "...ommsssssssssdddoo......",
  "...osssssssssdddoo........",
  "....oosssssdddo...........",
  "......ooosdddo............",
  "..........osddo...........",
  "..........osddo...........",
  "..........osddo...........",
  "..........osddo...........",
];

/** Head canvas: the base grid sits at (OX, OY) with room for hair volume and caps. */
export const HEAD_CANVAS = { w: 42, h: 46, ox: 9, oy: 9 };
/** Neck anchor in base-grid coordinates: placed on the skeleton's `neck` point. */
export const NECK = { x: 12, y: 24 };

const at = (x: number, y: number) => HEAD[y]?.[x] ?? ".";
const isHead = (x: number, y: number) => at(x, y) !== ".";
const isEar = (x: number, y: number) => y >= 10 && y <= 14 && x >= 13 && x <= 18 && "or".includes(at(x, y)) && !(at(x, y) === "o" && x > 18);

type Region = (x: number, y: number) => boolean;

function hairRegion(style: string): Region {
  const short: Region = (x, y) =>
    isHead(x, y) &&
    !isEar(x, y) &&
    ((y <= 5) ||
      (y <= 7 && x >= 6) ||
      (y <= 9 && x >= 9) ||
      (y <= 12 && x === 13) ||
      (x >= 18 && y <= 16) ||
      (x >= 17 && y <= 13));
  const volume = (r: Region, amount = 1): Region => (x, y) => {
    if (r(x, y)) return true;
    if (y > 12) return false;
    for (let k = 1; k <= amount; k++) if (r(x, y + k) || r(x - k, y) || r(x - k, y + k)) return true;
    return false;
  };
  switch (style) {
    case "buzz":
      return (x, y) => isHead(x, y) && !isEar(x, y) && (y <= 4 || (y <= 7 && x >= 8) || (x >= 18 && y <= 15) || (x >= 14 && y <= 9));
    case "curly": {
      const blob: Region = (x, y) => {
        const a = Math.atan2(y - 4, x - 14);
        const wob = 1 + 0.1 * Math.sin(a * 9) + 0.05 * Math.sin(a * 5 + 1);
        const e1 = Math.hypot((x - 14) / (14 * wob), (y - 4) / (10 * wob)) <= 1;
        const e2 = Math.hypot((x - 21) / (7 * wob), (y - 11) / (8 * wob)) <= 1;
        return (e1 && y <= 9 && !(x <= 6 && y >= 6)) || (e2 && x >= 17 && !isEar(x, y));
      };
      return (x, y) => blob(x, y) || volume(short)(x, y);
    }
    case "long": {
      const back: Region = (x, y) => y >= 8 && y <= 33 - Math.abs(Math.sin(x * 1.7)) * 2 && x >= 16 && x <= 25 + Math.floor((y - 8) / 8) && !isEar(x, y);
      return (x, y) => volume(short)(x, y) || back(x, y) || (x >= 3 && x <= 8 && y >= 4 && y <= 6);
    }
    case "bun": {
      return (x, y) => volume(short)(x, y) || Math.hypot(x - 23, y - 2) <= 4.6;
    }
    default:
      return (x, y) => volume(short, 1)(x, y) || (y === 6 && x >= 4 && x <= 9 && x % 2 === 0) || (y === 7 && (x === 6 || x === 8));
  }
}

function paintHair(c: PixelCanvas, a: Appearance, toC: (x: number, y: number) => [number, number]) {
  const r = ramp(O.hairColor, a.hairColor);
  const region = hairRegion(a.hairStyle);
  const layer = new PixelCanvas(c.w, c.h);
  for (let y = -8; y < 36; y++)
    for (let x = -4; x < 32; x++) {
      if (!region(x, y)) continue;
      // Cap: anything above the brim line is under (or replaced by) the crown.
      if (a.cap && y < 8 && x < 25) continue;
      if (a.cap && x <= 8 && y < 10) continue;
      const [cx, cy] = toC(x, y);
      let col = r[2];
      const front = x < 12 && y < 4;
      if (a.hairStyle === "buzz") col = bayer(x, y) < 0.55 ? r[2] : r[1];
      else if (a.hairStyle === "curly") {
        const q = rand(Math.floor(x / 2), Math.floor(y / 2), 3);
        col = q < 0.25 ? r[3] : q < 0.6 ? r[2] : r[1];
        if ((x + y) % 4 === 0 && rand(x, y, 5) < 0.4) col = r[3];
      } else if (a.hairStyle === "long" && y > 10) {
        col = x % 3 === 0 ? r[1] : r[2];
        if (x % 5 === 1) col = r[3];
      } else {
        if (front) col = r[3];
        if (x > 18 || y > 9) col = r[1];
        if ((x + y * 2) % 7 === 0 && y < 6) col = r[3];
      }
      layer.set(cx, cy, col);
    }
  // Outline only where hair meets empty space; a darker line where it meets skin.
  const outlined = layer.clone();
  for (let y = 0; y < c.h; y++)
    for (let x = 0; x < c.w; x++) {
      if (layer.alpha(x, y)) continue;
      const near = layer.alpha(x - 1, y) || layer.alpha(x + 1, y) || layer.alpha(x, y - 1) || layer.alpha(x, y + 1);
      if (near && !c.alpha(x, y)) outlined.set(x, y, r[0]);
    }
  for (let y = 0; y < c.h; y++)
    for (let x = 0; x < c.w; x++) {
      if (!layer.alpha(x, y)) continue;
      const below = c.alpha(x, y + 1) && !layer.alpha(x, y + 1);
      if (below && a.hairStyle !== "buzz") outlined.set(x, y, r[1]);
    }
  c.blit(outlined, 0, 0);
}

function beardRegion(style: string): Region {
  const jaw: Region = (x, y) => isHead(x, y) && !isEar(x, y) && x <= 16 && y <= 21;
  switch (style) {
    case "beard":
      return (x, y) =>
        (jaw(x, y) && ((y >= 17 && x <= 15) || (y >= 15 && x >= 9 && x <= 13) || (y >= 12 && x === 13 && y <= 14))) ||
        (y >= 21 && y <= 22 && x >= 3 && x <= 10) ||
        (y === 20 && x >= 2 && x <= 4);
    case "mustache":
      return (x, y) => (y === 17 && x >= 2 && x <= 7) || (y === 16 && x >= 4 && x <= 6);
    case "stubble":
      return (x, y) => jaw(x, y) && ((y >= 17 && x <= 15) || (y >= 15 && x >= 9 && x <= 13)) && at(x, y) !== "o";
    default:
      return () => false;
  }
}

function paintFacialHair(c: PixelCanvas, a: Appearance, toC: (x: number, y: number) => [number, number]) {
  if (a.facialHair === "none") return;
  const r = ramp(O.hairColor, a.hairColor);
  const region = beardRegion(a.facialHair);
  for (let y = 10; y < 25; y++)
    for (let x = -1; x < 18; x++) {
      if (!region(x, y)) continue;
      const [cx, cy] = toC(x, y);
      if (a.facialHair === "stubble") {
        if (bayer(x, y) < 0.4) c.px(cx, cy, r[1] + "a0");
        continue;
      }
      let col = rand(x, y, 9) < 0.25 ? r[3] : r[2];
      if (y >= 21 || x >= 13) col = r[1];
      const edge = !region(x - 1, y) || !region(x, y + 1) || !region(x + 1, y) || !region(x, y - 1);
      if (edge && (y >= 20 || x <= 3)) col = r[0];
      c.set(cx, cy, col);
    }
  // keep the mouth readable through a full beard / under a mustache
  if (a.facialHair === "beard" || a.facialHair === "mustache") {
    const [mx, my] = toC(4, 18);
    c.set(mx, my, r[0]);
    c.set(mx + 1, my, mix(r[0], "#a04050", 0.5));
  }
}

function paintGlasses(c: PixelCanvas, a: Appearance, toC: (x: number, y: number) => [number, number]) {
  if (a.glasses === "none") return;
  const frame = "#1a1420";
  const pts: [number, number][] = [];
  if (a.glasses === "round") {
    for (let y = 10; y <= 15; y++)
      for (let x = 2; x <= 9; x++) {
        const d = Math.hypot((x - 5.5) / 3.4, (y - 12.5) / 2.9);
        if (d <= 1.05 && d >= 0.62) pts.push([x, y]);
      }
  } else {
    for (let x = 2; x <= 9; x++) {
      pts.push([x, 10], [x, 14]);
    }
    for (let y = 10; y <= 14; y++) pts.push([2, y], [9, y]);
  }
  // lens glare
  for (let y = 11; y <= 13; y++) for (let x = 3; x <= 8; x++) {
    const [cx, cy] = toC(x, y);
    if (x === 7 && y === 11) c.px(cx, cy, "#ffffffa0");
    else c.px(cx, cy, "#d8e8ff22");
  }
  for (const [x, y] of pts) {
    const [cx, cy] = toC(x, y);
    c.set(cx, cy, frame);
  }
  // temple arm back to the ear
  for (let x = 10; x <= 14; x++) {
    const [cx, cy] = toC(x, 11);
    c.set(cx, cy, frame);
  }
}

function paintCap(c: PixelCanvas, a: Appearance, toC: (x: number, y: number) => [number, number]) {
  if (!a.cap) return;
  const r = ramp(O.capColor, a.capColor);
  const crown: Region = (x, y) => y <= 8 && Math.hypot((x - 14) / 12.2, (y - 6.5) / 9) <= 1 && x >= 2;
  const layer = new PixelCanvas(c.w, c.h);
  for (let y = -4; y <= 8; y++)
    for (let x = 0; x <= 27; x++) {
      if (!crown(x, y)) continue;
      const [cx, cy] = toC(x, y);
      let col = r[2];
      if (x < 9 && y < 3) col = r[3];
      if (x > 20) col = r[1];
      if (y === 8) col = r[1];
      layer.set(cx, cy, col);
    }
  // panel seam and button
  for (let y = -2; y <= 7; y++) {
    const [cx, cy] = toC(13 - Math.floor((y + 2) / 3), y);
    layer.pxOnto(cx, cy, r[1]);
  }
  if (!a.headphones) {
    const top = toC(13, -3);
    layer.set(top[0], top[1] - 1, r[1]);
    layer.set(top[0] + 1, top[1] - 1, r[1]);
  }
  // strap opening at the back
  const back = toC(25, 6);
  layer.clear(back[0], back[1]);
  layer.clear(back[0], back[1] + 1);
  layer.outline(r[0]);
  c.blit(layer, 0, 0);
  // brim reaching forward over the face
  const brim: [number, number, string][] = [];
  for (let x = -6; x <= 7; x++) {
    brim.push([x, 7, x < 0 ? r[3] : r[2]]);
    brim.push([x, 8, r[1]]);
  }
  for (const [x, y, col] of brim) {
    const [cx, cy] = toC(x, y);
    c.set(cx, cy, col);
  }
  for (let x = -7; x <= 7; x++) {
    const [cx, cy] = toC(x, 6);
    if (x < 3) c.set(cx, cy, r[0]);
    const [bx, by] = toC(x, 9);
    if (x < 2) c.set(bx, by, r[0]);
  }
  const [ex, ey] = toC(-7, 7);
  c.set(ex, ey, r[0]);
  c.set(ex, ey + 1, r[0]);
  // brim shadow across the forehead
  for (let x = 2; x <= 9; x++) {
    const [cx, cy] = toC(x, 9);
    c.pxOnto(cx, cy, "#2a102860");
  }
}

function paintHeadphones(c: PixelCanvas, a: Appearance, toC: (x: number, y: number) => [number, number]) {
  if (!a.headphones) return;
  const r = ramp(O.headphonesColor, a.headphonesColor);
  // band follows whatever is on top of the head (hair, bun, or cap crown)
  const cols = [15, 16, 17];
  const cupTop = 9;
  for (const bx of cols) {
    const [cx] = toC(bx, 0);
    let topY = c.h;
    for (let y = 0; y < c.h; y++)
      if (c.alpha(cx, y)) {
        topY = y;
        break;
      }
    const [, cupTopC] = toC(bx, cupTop);
    // the band rests on the silhouette: its outline replaces the top pixel row
    for (let y = topY; y <= cupTopC; y++) {
      const col = bx === 16 ? (y === topY + 1 ? r[3] : r[2]) : r[0];
      c.set(cx, y, col);
    }
    c.set(cx, topY, r[0]);
  }
  // ear cup
  for (let y = 9; y <= 16; y++)
    for (let x = 13; x <= 19; x++) {
      const corner = (y === 9 || y === 16) && (x === 13 || x === 19);
      if (corner) continue;
      const [cx, cy] = toC(x, y);
      const edge = y === 9 || y === 16 || x === 13 || x === 19;
      let col = edge ? r[0] : r[2];
      if (!edge && (x === 14 || y === 10)) col = r[3];
      if (!edge && x === 18) col = r[1];
      c.set(cx, cy, col);
    }
  const [dx, dy] = toC(16, 12);
  c.set(dx, dy, r[1]);
  c.set(dx, dy + 1, r[1]);
}

export type HeadOpts = { eyesClosed?: boolean; blink?: boolean };

/** Composite the full head (skin, face, hair, facial hair, glasses, cap, headphones). */
export function paintHead(a: Appearance, opts: HeadOpts = {}): PixelCanvas {
  const c = new PixelCanvas(HEAD_CANVAS.w, HEAD_CANVAS.h);
  const toC = (x: number, y: number): [number, number] => [x + HEAD_CANVAS.ox, y + HEAD_CANVAS.oy];
  const skin = ramp(O.skin, a.skin) as Ramp4;
  const hair = ramp(O.hairColor, a.hairColor);
  const key: Record<string, string> = {
    o: skin[0],
    s: skin[2],
    d: skin[1],
    l: skin[3],
    e: "#1a1220",
    b: hair[1],
    r: mix(skin[1], skin[0], 0.35),
    k: mix(skin[2], "#e0607a", 0.28),
    m: mix(skin[0], "#b04050", 0.5),
  };

  // Hair that sits behind the head (long hair's back panel) is drawn later on top;
  // the head silhouette is simple enough that a single pass reads well.
  c.sprite(HEAD, key, HEAD_CANVAS.ox, HEAD_CANVAS.oy);
  const closed = opts.eyesClosed || opts.blink;
  if (closed) {
    for (const [x, y] of [[5, 12], [6, 12], [5, 13], [6, 13]] as const) {
      const [cx, cy] = toC(x, y);
      c.set(cx, cy, skin[2]);
    }
    for (const x of [4, 5, 6]) {
      const [cx, cy] = toC(x, 13);
      c.set(cx, cy, skin[0]);
    }
  } else {
    const [gx, gy] = toC(6, 12);
    c.set(gx, gy, "#f4f0ff");
  }
  paintFacialHair(c, a, toC);
  paintHair(c, a, toC);
  paintGlasses(c, a, toC);
  paintCap(c, a, toC);
  paintHeadphones(c, a, toC);
  return c;
}
