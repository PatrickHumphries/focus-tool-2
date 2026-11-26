import { PixelCanvas, bayer, mix, rimLight, type Pt } from "../pixel";
import scene from "../data/scene.json";
import { APPEARANCE_OPTIONS as O, ramp, type Appearance, type Ramp4 } from "./appearance";
import { HEAD_CANVAS, NECK, paintHead } from "./head";
import { POSES, skeletonAt, type ActivityId, type Prop } from "./poses";

/**
 * Renders one animation frame of the character into a canvas covering the
 * activity's bounds. The same function feeds the room scene and the
 * customisation preview, so both always show identical layers.
 */

const add = (a: Pt, b: Pt): Pt => [a[0] + b[0], a[1] + b[1]];
const sub = (a: Pt, b: Pt): Pt => [a[0] - b[0], a[1] - b[1]];
const scale = (a: Pt, k: number): Pt => [a[0] * k, a[1] * k];
const norm = (a: Pt): Pt => {
  const l = Math.hypot(a[0], a[1]) || 1;
  return [a[0] / l, a[1] / l];
};

/** A shaded, outlined limb segment. */
function limb(c: PixelCanvas, a: Pt, b: Pt, r: number, rp: Ramp4, light: Pt = [-0.7, -0.7]) {
  c.stroke(a, b, r + 1, rp[0]);
  c.stroke(a, b, r, rp[1]);
  c.stroke(add(a, scale(light, 0.8)), add(b, scale(light, 0.8)), Math.max(0.5, r - 0.8), rp[2]);
  if (r >= 2.5) c.stroke(add(a, scale(light, r - 0.6)), add(b, scale(light, r - 0.6)), 0.5, rp[3]);
}

function hand(c: PixelCanvas, p: Pt, skin: Ramp4, far: boolean) {
  const [x, y] = [Math.round(p[0]), Math.round(p[1])];
  c.rect(x - 2, y - 2, 5, 4, skin[0]);
  c.rect(x - 1, y - 1, 3, 2, far ? skin[1] : skin[2]);
  c.px(x - 2, y - 1, far ? skin[1] : skin[2]); // fingers reaching forward
  c.px(x - 3, y, skin[0]);
  if (!far) c.px(x - 1, y - 1, skin[3]);
}

function shoe(c: PixelCanvas, p: Pt, dir: "forward" | "up", far: boolean) {
  const [x, y] = [Math.round(p[0]), Math.round(p[1])];
  const sole = "#3a3040";
  const body = far ? "#b8b0c0" : "#e4dce8";
  const hi = "#fbf8fc";
  if (dir === "forward") {
    c.rect(x - 7, y - 2, 10, 5, "#1a1420");
    c.rect(x - 6, y - 1, 8, 3, body);
    c.hline(x - 6, x + 1, y + 2, sole);
    c.hline(x - 5, x - 1, y - 1, hi);
    c.px(x - 2, y - 1, "#9a90a4");
  } else {
    c.rect(x - 2, y - 7, 5, 9, "#1a1420");
    c.rect(x - 1, y - 6, 3, 7, body);
    c.vline(x - 1, y - 6, y - 1, hi);
    c.hline(x - 1, x + 1, y, sole);
  }
}

/** Torso polygon between local neck `N` and hip `H`, shaded and detailed per garment. */
function torso(c: PixelCanvas, N: Pt, H: Pt, a: Appearance, top: Ramp4, skin: Ramp4) {
  const u = norm(sub(N, H)); // up the spine
  const f: Pt = [u[1], -u[0]]; // facing direction (left when upright)
  const P = (base: Pt, fk: number, uk: number): Pt => add(add(base, scale(f, fk)), scale(u, uk));
  const shape: Pt[] = [P(N, 4, 0), P(N, 7, -6), P(H, 7, 3), P(H, 6, -1), P(H, -8, -1), P(H, -8, 4), P(N, -8, -8), P(N, -6, 0)];
  const outline = shape.map((p) => {
    const c0: Pt = [(N[0] + H[0]) / 2, (N[1] + H[1]) / 2];
    const d = norm(sub(p, c0));
    return add(p, d);
  });
  c.poly(outline, top[0]);
  c.poly(shape, top[2]);
  // shading: lit front, darker back, waistband
  const tmp = new PixelCanvas(c.w, c.h);
  tmp.poly(shape, "#000");
  for (let y = 0; y < c.h; y++)
    for (let x = 0; x < c.w; x++) {
      if (!tmp.alpha(x, y)) continue;
      const rel = sub([x, y], H);
      const along = rel[0] * u[0] + rel[1] * u[1];
      const across = rel[0] * f[0] + rel[1] * f[1];
      let col: string | null = null;
      if (across > 4.5) col = top[3];
      else if (across < -5.5) col = top[1];
      if (along < 2.5) col = top[1];
      if (a.top === "sweater" && (Math.floor(along) % 7 === 3 || Math.floor(along) % 7 === 4) && along > 4) col = mix(top[2], "#efe6d6", 0.55);
      if (a.top === "flannel") {
        const gx = Math.floor((across + 20) / 3);
        const gy = Math.floor(along / 3);
        if (gx % 3 === 0 || gy % 3 === 0) col = mix(col ?? top[2], "#1a1010", 0.35);
        if (gx % 3 === 0 && gy % 3 === 0) col = mix(top[2], "#1a1010", 0.55);
      }
      if (col) c.set(x, y, col);
    }
  // collar / neckline details
  if (a.top === "hoodie") {
    // hood bunched at the back of the neck
    const hood = P(N, -6, 1);
    c.disc(hood[0], hood[1], 4.2, top[0]);
    c.disc(hood[0], hood[1], 3.2, top[1]);
    c.disc(hood[0] + f[0], hood[1] + f[1] - 1, 1.8, top[2]);
    // drawstrings
    const d0 = P(N, 3, -1);
    c.line(d0[0], d0[1], d0[0] + f[0] * 0.5 - u[0] * 6, d0[1] - u[1] * 6, "#e8e0d8");
    // front pocket seam
    const p0 = P(H, 6, 9);
    const p1 = P(H, -1, 9);
    c.line(p0[0], p0[1], p1[0], p1[1], top[1]);
  } else if (a.top === "tee") {
    const n0 = P(N, 3, 0);
    c.disc(n0[0], n0[1], 1.5, skin[2]);
    c.line(n0[0] - 2, n0[1] + 1, n0[0] + 2, n0[1] + 1, top[1]);
  } else if (a.top === "flannel") {
    const c0 = P(N, 4, -1);
    c.poly([c0, P(N, 1, -5), P(N, -2, 0)], top[3]);
    const b0 = P(N, 6, -6);
    const b1 = P(H, 6, 3);
    for (let i = 0; i < 4; i++) c.px(b0[0] + (b1[0] - b0[0]) * (i / 4), b0[1] + (b1[1] - b0[1]) * (i / 4), "#e8dcc8");
  } else if (a.top === "sweater") {
    const n0 = P(N, 0, 0);
    c.stroke(P(N, 4, 0), P(N, -5, 0), 1, top[1]);
    void n0;
  }
}

function drawProp(c: PixelCanvas, p: Prop) {
  if (p.kind === "keyboard") {
    const { x, y } = p;
    c.rect(x, y, 22, 4, "#1a1420");
    c.rect(x + 1, y, 20, 2, "#4a4458");
    for (let i = x + 2; i < x + 20; i += 2) c.px(i, y, "#9a92aa");
    c.hline(x + 6, x + 14, y + 1, "#7a7290");
    c.hline(x + 1, x + 20, y + 2, "#2a2436");
    return;
  }
  if (p.kind === "notebook") {
    const { x, y } = p;
    // keyboard pushed back behind the notebook
    c.rect(x - 8, y - 1, 18, 2, "#1a1420");
    c.hline(x - 7, x + 8, y - 1, "#5a546a");
    // open notebook seen from above at an angle
    const pg: Pt[] = [
      [x + 1, y + 1],
      [x + 21, y + 1],
      [x + 22, y + 5],
      [x, y + 5],
    ];
    c.poly(
      [
        [x, y],
        [x + 22, y],
        [x + 23, y + 6],
        [x - 1, y + 6],
      ],
      "#3a2a3a",
    );
    c.poly(pg, "#f6efe2");
    c.vline(x + 11, y + 1, y + 5, "#c8b8a8");
    c.hline(x, x + 22, y + 5, "#b04a4a");
    for (let i = 0; i < Math.min(p.ink, 5); i++) {
      const lx = x + 13 + (i % 2) * 0;
      c.hline(lx, lx + 2 + ((i * 3) % 4), y + 2 + (i % 3), "#3a3a6a");
    }
    c.hline(x + 3, x + 8, y + 2, "#8a8aa8");
    c.hline(x + 2, x + 7, y + 3, "#8a8aa8");
    return;
  }
  if (p.kind === "book") {
    const { x, y } = p;
    // open book tilted toward the reader: two pages and a cover edge
    const cover = "#7a3048";
    c.poly(
      [
        [x - 8, y - 6],
        [x + 2, y - 3],
        [x + 3, y + 6],
        [x - 7, y + 3],
      ],
      "#24121c",
    );
    c.poly(
      [
        [x - 7, y - 5],
        [x + 1, y - 2],
        [x + 2, y + 5],
        [x - 6, y + 2],
      ],
      cover,
    );
    // pages
    c.poly(
      [
        [x - 6, y - 6],
        [x, y - 4],
        [x + 1, y + 3],
        [x - 5, y + 1],
      ],
      "#f4ead6",
    );
    c.line(x, y - 4, x + 1, y + 3, "#c4b498");
    for (let i = 0; i < 4; i++) c.hline(x - 4, x - 1, y - 3 + i * 1.6, "#a89a88");
    if (p.turn > 0) {
      // a page lifting over the spine
      const lift = [0, 6, 8, 5][p.turn];
      c.poly(
        [
          [x - 1, y - 4],
          [x - 1 - lift * 0.4, y - 4 - lift],
          [x + 2 - lift * 0.2, y - 2 - lift],
          [x + 1, y + 2],
        ],
        "#fff8ea",
      );
      c.line(x - 1 - lift * 0.4, y - 4 - lift, x + 2 - lift * 0.2, y - 2 - lift, "#b0a08c");
    }
  }
}

/** The cap hung on a bedpost while sleeping: crown seen from the side, brim angled down. */
function hangingCap(c: PixelCanvas, p: Pt, r: Ramp4) {
  const [x, y] = [Math.round(p[0]), Math.round(p[1])];
  c.ellipse(x, y, 6, 4, r[0]);
  c.ellipse(x, y, 5, 3, r[2]);
  c.rect(x - 5, y + 2, 11, 2, r[0]);
  c.hline(x - 4, x + 4, y - 2, r[3]);
  c.hline(x - 4, x + 5, y + 2, r[1]);
  c.line(x - 6, y + 2, x - 10, y + 5, r[0]);
  c.line(x - 5, y + 3, x - 9, y + 5, r[1]);
  c.px(x, y - 4, r[1]);
}

export type RenderOpts = { lampOn?: boolean; blink?: boolean };

export type CharacterFrame = { canvas: PixelCanvas; x: number; y: number };

export function renderCharacter(a: Appearance, activity: ActivityId, frame: number, opts: RenderOpts = {}): CharacterFrame {
  const def = POSES[activity];
  const b = def.bounds;
  const s = skeletonAt(activity, frame);
  const c = new PixelCanvas(b.w, b.h);
  const L = (p: Pt): Pt => [p[0] - b.x, p[1] - b.y];
  const skin = ramp(O.skin, a.skin);
  const top = ramp(O.topColor, a.topColor);
  const bottom = ramp(O.bottomColor, a.bottomColor);
  const dimTop: Ramp4 = [top[0], mix(top[1], "#000000", 0.3), top[1], top[2]];
  const dimBottom: Ramp4 = [bottom[0], mix(bottom[1], "#000000", 0.3), bottom[1], bottom[2]];
  const dimSkin: Ramp4 = [skin[0], mix(skin[1], "#000000", 0.2), skin[1], skin[2]];

  const N = L(s.neck);
  const H = L(s.hip);
  const S = L(s.shoulder);
  const farShift: Pt = [2, -1];

  // props that sit behind the hands
  if (s.prop && s.prop.kind !== "book") drawProp(c, { ...s.prop, x: s.prop.x - b.x, y: s.prop.y - b.y });

  const sleeves = a.top === "tee" ? "short" : "long";
  const legs = a.bottom === "shorts" ? "short" : "long";

  const drawArm = (arm: { elbow: Pt; hand: Pt }, far: boolean) => {
    const sh = far ? add(S, farShift) : S;
    const E = L(arm.elbow);
    const W = L(arm.hand);
    const tr = far ? dimTop : top;
    const sk = far ? dimSkin : skin;
    if (sleeves === "short") {
      const mid: Pt = [(sh[0] + E[0]) / 2, (sh[1] + E[1]) / 2];
      limb(c, sh, E, 2.4, sk);
      limb(c, E, W, 2, sk);
      limb(c, sh, mid, 3, tr);
    } else {
      limb(c, sh, E, 3, tr);
      limb(c, E, W, 2.6, tr);
      // cuff
      const cuff = add(W, scale(norm(sub(E, W)), 2.5));
      c.disc(cuff[0], cuff[1], 1.6, tr[1]);
    }
    hand(c, W, sk, far);
  };

  const drawLeg = (leg: { knee: Pt; foot: Pt }, far: boolean) => {
    const hp = far ? add(H, farShift) : H;
    const K = L(leg.knee);
    const F = L(leg.foot);
    const pr = far ? dimBottom : bottom;
    const sk = far ? dimSkin : skin;
    const dir = far ? def.footDir : def.nearFootDir ?? def.footDir;
    const shinEnd = add(F, dir === "forward" ? [0, -2] : [2, 0]);
    if (legs === "short") {
      limb(c, hp, K, 4.4, pr);
      limb(c, K, shinEnd, 2.8, sk);
      c.stroke(K, add(K, scale(norm(sub(F, K)), 2)), 3.6, pr[1]);
    } else {
      limb(c, hp, K, 4.4, pr);
      limb(c, K, shinEnd, 3.4, pr);
      if (a.bottom === "joggers") {
        const cuff = add(F, dir === "forward" ? [0, -4] : [4, 0]);
        c.disc(cuff[0], cuff[1], 2.6, pr[1]);
      }
      if (a.bottom === "jeans" && !far) {
        // seam highlight down the thigh
        const m0 = add(hp, [0, -2]);
        const m1 = add(K, [0, -2]);
        c.line(m0[0], m0[1], m1[0], m1[1], pr[3]);
      }
    }
    shoe(c, F, dir, far);
  };

  drawArm(s.armFar, true);
  drawLeg(s.legFar, true);
  drawLeg(s.legNear, false);
  torso(c, N, H, a, top, skin);

  // head: rotate for lying poses
  const wearing = def.capOff ? { ...a, cap: false } : a;
  const head = paintHead(wearing, { eyesClosed: def.eyes === "closed", blink: opts.blink });
  if (def.capOff && a.cap) hangingCap(c, L(def.capOff.hangAt), ramp(O.capColor, a.capColor));
  const neckC: Pt = [NECK.x + HEAD_CANVAS.ox, NECK.y + HEAD_CANVAS.oy];
  const ho = s.headOffset;
  if (def.headRot === 90) {
    const rotNeck: Pt = [HEAD_CANVAS.h - 1 - neckC[1], neckC[0]];
    c.blit(head, Math.round(N[0] - rotNeck[0] + ho[0]), Math.round(N[1] - rotNeck[1] + ho[1]), { rot90: true });
  } else {
    c.blit(head, Math.round(N[0] - neckC[0] + ho[0]), Math.round(N[1] - neckC[1] + ho[1]));
  }

  // collar sits over the base of the neck
  const u = norm(sub(N, H));
  const f: Pt = [u[1], -u[0]];
  const col0 = add(N, scale(f, 3));
  const col1 = add(N, scale(f, -4));
  c.stroke(col0, col1, 1.1, top[1]);
  c.stroke(add(col0, scale(u, -1)), add(col1, scale(u, -1)), 0.6, top[2]);

  if (s.prop?.kind === "book") drawProp(c, { ...s.prop, x: s.prop.x - b.x, y: s.prop.y - b.y });
  drawArm(s.armNear, false);

  // rim light from the desk lamp when it's on and we're close to it
  if (opts.lampOn && def.place === "desk") {
    const lamp: Pt = [scene.lights.lamp.x - b.x, scene.lights.lamp.y - b.y + 8];
    const rim = rimLight(c, lamp, "#ffc27a", { maxDist: 150, strength: 0.9 });
    for (let y = 0; y < c.h; y++)
      for (let x = 0; x < c.w; x++) {
        const r = rim.get(x, y);
        if (!r[3]) continue;
        const cur = c.get(x, y);
        const t = (r[3] / 255) * 0.55;
        c.set(x, y, [cur[0] + (r[0] - cur[0]) * t, cur[1] + (r[1] - cur[1]) * t, cur[2] + (r[2] - cur[2]) * t, cur[3]]);
      }
  }
  void bayer;
  return { canvas: c, x: b.x, y: b.y };
}

export function frameCount(activity: ActivityId) {
  return POSES[activity].frames.length;
}

export function frameDurations(activity: ActivityId) {
  return POSES[activity].frames.map((f) => f.dur);
}
