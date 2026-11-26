/**
 * Automated checks for the layering rules from the art brief: hats over hair,
 * headphones over hats, hands on props, body on the chair and the sleeper
 * under the quilt — for several appearances and every activity.
 */
import { describe, expect, it } from "vitest";
import { renderCharacter } from "@/art/character/render";
import { paintHead, HEAD_CANVAS } from "@/art/character/head";
import { ACTIVITIES, POSES, skeletonAt } from "@/art/character/poses";
import { APPEARANCE_OPTIONS as O, DEFAULT_APPEARANCE, type Appearance } from "@/art/character/appearance";
import { paintQuiltSleep } from "@/art/room/furniture";
import { rgba } from "@/art/pixel";
import roomOptions from "@/art/data/room-options.json";

const LOOKS: Appearance[] = [
  DEFAULT_APPEARANCE,
  { ...DEFAULT_APPEARANCE, skin: "deep", hairStyle: "curly", hairColor: "lilac", cap: true, capColor: "tomato", headphones: true, headphonesColor: "cream", glasses: "round", facialHair: "beard" },
  { ...DEFAULT_APPEARANCE, skin: "porcelain", hairStyle: "long", hairColor: "auburn", cap: false, headphones: true, glasses: "square", facialHair: "none", top: "tee", bottom: "shorts" },
  { ...DEFAULT_APPEARANCE, skin: "olive", hairStyle: "bun", hairColor: "blonde", cap: true, capColor: "sage", headphones: false, top: "flannel" },
];

const hex = (c: number[]) => "#" + c.slice(0, 3).map((v) => v.toString(16).padStart(2, "0")).join("");
const rampSet = (list: { id: string; ramp?: string[] }[], id: string) => new Set((list.find((o) => o.id === id)!.ramp ?? []).map((c) => hex(rgba(c))));

describe("character renders every activity for every look", () => {
  for (const a of LOOKS)
    for (const act of ACTIVITIES)
      it(`${a.hairStyle}/${a.skin} ${act}`, () => {
        for (let f = 0; f < POSES[act].frames.length; f++) {
          const out = renderCharacter(a, act, f, { lampOn: true });
          expect(out.canvas.bounds()).not.toBeNull();
        }
      });
});

describe("hats and headphones sit over hair", () => {
  for (const a of LOOKS.filter((l) => l.cap)) {
    it(`cap crown is the top layer (${a.hairStyle})`, () => {
      const head = paintHead(a);
      const cap = rampSet(O.capColor, a.capColor);
      const phones = a.headphones ? rampSet(O.headphonesColor, a.headphonesColor) : new Set<string>();
      // Columns over the skull (base x 3..21); the bun/curls may only peek out behind the cap.
      for (let bx = 3; bx <= 21; bx++) {
        const x = bx + HEAD_CANVAS.ox;
        let top: string | null = null;
        for (let y = 0; y < head.h; y++)
          if (head.alpha(x, y)) {
            top = hex(head.get(x, y));
            break;
          }
        expect(top, `column ${bx}`).not.toBeNull();
        expect(cap.has(top!) || phones.has(top!), `column ${bx} top pixel ${top}`).toBe(true);
      }
    });
  }

  it("headphone band rests on whatever is on top of the head", () => {
    for (const a of LOOKS.filter((l) => l.headphones)) {
      const head = paintHead(a);
      const phones = rampSet(O.headphonesColor, a.headphonesColor);
      for (const bx of [15, 16, 17]) {
        const x = bx + HEAD_CANVAS.ox;
        let topY = -1;
        for (let y = 0; y < head.h; y++)
          if (head.alpha(x, y)) {
            topY = y;
            break;
          }
        expect(phones.has(hex(head.get(x, topY)))).toBe(true);
        // and it doesn't float: the pixel just below the band's top is still band or head
        expect(head.alpha(x, topY + 2)).toBeGreaterThan(0);
      }
    }
  });
});

describe("hands, props and seat line up", () => {
  it("typing hands stay on the keyboard", () => {
    for (let f = 0; f < POSES.type.frames.length; f++) {
      const s = skeletonAt("type", f);
      for (const h of [s.armNear.hand, s.armFar.hand]) {
        expect(h[0]).toBeGreaterThanOrEqual(84);
        expect(h[0]).toBeLessThanOrEqual(106);
        expect(Math.abs(h[1] - 158)).toBeLessThanOrEqual(2);
      }
    }
  });

  it("the writing hand travels across the notebook page", () => {
    const xs = POSES.write.frames.map((_, f) => skeletonAt("write", f).armNear.hand[0]);
    const prop = POSES.write.base.prop!;
    expect(Math.min(...xs)).toBeGreaterThanOrEqual(prop.x);
    expect(Math.max(...xs)).toBeLessThanOrEqual(prop.x + 22);
    expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThanOrEqual(6);
  });

  it("reading holds the book between both hands", () => {
    const s = skeletonAt("read", 0);
    const book = s.prop!;
    for (const h of [s.armNear.hand, s.armFar.hand]) expect(Math.hypot(h[0] - book.x, h[1] - book.y)).toBeLessThanOrEqual(7);
    expect(POSES.read.frames.some((f) => (f.prop as { turn?: number } | undefined)?.turn)).toBe(true);
  });

  it("seated poses sit on the chair seat", () => {
    for (const act of ["type", "write", "read"] as const) {
      const hip = POSES[act].base.hip;
      expect(hip[0]).toBeGreaterThanOrEqual(118);
      expect(hip[0]).toBeLessThanOrEqual(148);
      expect(hip[1]).toBeGreaterThanOrEqual(171);
      expect(hip[1]).toBeLessThanOrEqual(178);
    }
  });
});

describe("the sleeper is under the quilt", () => {
  for (const a of LOOKS)
    for (const b of roomOptions.bedding)
      it(`${a.hairStyle} under ${b.id}`, () => {
        for (let f = 0; f < POSES.sleep.frames.length; f++) {
          const ch = renderCharacter(a, "sleep", f);
          const breath = (POSES.sleep.frames[f].breath ?? 0) as 0 | 1;
          const quilt = paintQuiltSleep(b.pattern, b.colors, breath);
          let body = 0;
          let uncovered = 0;
          let head = 0;
          let headCovered = 0;
          for (let y = 0; y < ch.canvas.h; y++)
            for (let x = 0; x < ch.canvas.w; x++) {
              if (!ch.canvas.alpha(x, y)) continue;
              const sx = x + ch.x;
              const sy = y + ch.y;
              if (sx >= 455 && sy < 150) continue; // the cap hanging on the bedpost
              if (sx < 428) {
                body++;
                if (!quilt.alpha(sx, sy)) uncovered++;
              } else if (sx >= 438) {
                head++;
                if (quilt.alpha(sx, sy)) headCovered++;
              }
            }
          expect(body).toBeGreaterThan(100);
          expect(uncovered, "body pixels poking out of the quilt").toBe(0);
          expect(headCovered / head, "the face should rest on the pillow, not under the quilt").toBeLessThan(0.05);
        }
      });

  it("a cap is hung on the bedpost instead of worn in bed", () => {
    const a = LOOKS[1];
    const ch = renderCharacter(a, "sleep", 0);
    const cap = rampSet(O.capColor, a.capColor);
    const [hx, hy] = POSES.sleep.capOff!.hangAt;
    let found = 0;
    for (let y = hy - 6; y <= hy + 6; y++) for (let x = hx - 10; x <= hx + 7; x++) if (cap.has(hex(ch.canvas.get(x - ch.x, y - ch.y)))) found++;
    expect(found).toBeGreaterThan(20);
  });
});
