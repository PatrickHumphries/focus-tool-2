/**
 * Reproducible generator for every room texture.
 *
 *   npm run art
 *
 * Writes cropped PNG layers to public/art/room/ and a manifest describing each
 * layer's offset in the 480x270 scene. Also writes full-scene composites to
 * art-preview/ for quick visual review. Edit the painters in src/art/room/*.ts
 * (or the data in src/art/data/*.json) and re-run to revise a single piece.
 */
import { mkdirSync, writeFileSync, rmSync } from "node:fs";
import path from "node:path";
import { PNG } from "pngjs";
import { PixelCanvas, rgba } from "../src/art/pixel";
import scene from "../src/art/data/scene.json";
import options from "../src/art/data/room-options.json";
import { paintShell, paintBlinds, paintRug, paintFloorTile } from "../src/art/room/shell";
import { paintSunset, paintNight } from "../src/art/room/sky";
import { paintDecor, paintStringLights } from "../src/art/room/decor";
import { paintPrints } from "../src/art/room/prints";
import {
  paintDeskBack,
  paintDeskFront,
  paintMonitor,
  paintScreen,
  paintLamp,
  paintMug,
  paintChair,
  paintChairArm,
  paintBed,
  paintPillow,
  paintQuiltFlat,
  paintQuiltSleep,
  paintDeskPlant,
} from "../src/art/room/furniture";
import {
  paintLampGlow,
  paintLampRim,
  paintStringGlow,
  paintWindowGlow,
  paintAmbient,
  paintScreenGlow,
  paintHoverOutline,
} from "../src/art/room/lighting";
import { renderCharacter } from "../src/art/character/render";
import { DEFAULT_APPEARANCE, type Appearance } from "../src/art/character/appearance";
import type { ActivityId } from "../src/art/character/poses";

const OUT = path.resolve("public/art/room");
const PREVIEW = path.resolve("art-preview");

type Entry = { file: string; x: number; y: number; w: number; h: number };
const manifest: Record<string, Entry> = {};
const full: Record<string, PixelCanvas> = {};

function toPng(c: PixelCanvas, file: string, scale = 1) {
  const png = new PNG({ width: c.w * scale, height: c.h * scale });
  for (let y = 0; y < c.h * scale; y++)
    for (let x = 0; x < c.w * scale; x++) {
      const s = (Math.floor(y / scale) * c.w + Math.floor(x / scale)) * 4;
      const d = (y * c.w * scale + x) * 4;
      png.data[d] = c.data[s];
      png.data[d + 1] = c.data[s + 1];
      png.data[d + 2] = c.data[s + 2];
      png.data[d + 3] = c.data[s + 3];
    }
  writeFileSync(file, PNG.sync.write(png));
}

function save(key: string, c: PixelCanvas, opts: { noCrop?: boolean } = {}) {
  full[key] = c;
  const b = opts.noCrop ? { x: 0, y: 0, w: c.w, h: c.h } : c.bounds() ?? { x: 0, y: 0, w: 1, h: 1 };
  const file = key.replace(/@/g, "--") + ".png";
  toPng(c.crop(b.x, b.y, b.w, b.h), path.join(OUT, file));
  manifest[key] = { file, ...b };
}

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
mkdirSync(PREVIEW, { recursive: true });

save("sky@sunset", paintSunset());
save("sky@night", paintNight());
save("room-shell", paintShell());
save("window-blinds", paintBlinds());
save("decor", paintDecor());
for (const p of options.prints) save(`prints@${p.id}`, paintPrints(p.id));
save("string-lights@on", paintStringLights(true));
save("string-lights@off", paintStringLights(false));
save("rug", paintRug());
save("floor-tile", paintFloorTile(), { noCrop: true });
save("lamp@on", paintLamp(true));
save("lamp@off", paintLamp(false));
save("monitor", paintMonitor());
save("mug", paintMug());
for (const d of options.desk) {
  save(`desk-back@${d.id}`, paintDeskBack(d.colors));
  save(`desk-front@${d.id}`, paintDeskFront(d.colors));
}
save("chair", paintChair());
save("chair-arm", paintChairArm());
save("bed", paintBed());
save("pillow", paintPillow());
for (const b of options.bedding) {
  save(`quilt-flat@${b.id}`, paintQuiltFlat(b.pattern, b.colors));
  save(`quilt-sleep@${b.id}-0`, paintQuiltSleep(b.pattern, b.colors, 0));
  save(`quilt-sleep@${b.id}-1`, paintQuiltSleep(b.pattern, b.colors, 1));
}
save("desk-plant", paintDeskPlant());

// Screen frames are saved at their own size (placed at scene.screen).
const screenKeys: string[] = [];
const screens: [string, PixelCanvas][] = [
  ["screen@wallpaper", paintScreen("wallpaper")],
  ["screen@off", paintScreen("off")],
  ...Array.from({ length: 6 }, (_, i) => [`screen@code-${i}`, paintScreen("code", i)] as [string, PixelCanvas]),
];
for (const [key, c] of screens) {
  const file = key.replace(/@/g, "--") + ".png";
  toPng(c, path.join(OUT, file));
  manifest[key] = { file, x: scene.screen.x, y: scene.screen.y, w: c.w, h: c.h };
  screenKeys.push(key);
}

// Lighting
const silhouettes = new PixelCanvas(scene.width, scene.height);
for (const k of ["monitor", "mug", "desk-back@oak", "desk-front@oak", "chair", "chair-arm", "lamp@on"]) silhouettes.blit(full[k], 0, 0);
save("lamp-rim@on", paintLampRim(silhouettes));
save("lamp-glow@on", paintLampGlow());
save("string-glow@on", paintStringGlow());
save("window-glow@sunset", paintWindowGlow("sunset"));
save("window-glow@night", paintWindowGlow("night"));
save("ambient", paintAmbient(full["room-shell"], full["window-blinds"]), { noCrop: true });
save("screen-glow", paintScreenGlow());

const deskShape = new PixelCanvas(scene.width, scene.height);
for (const k of ["desk-back@oak", "desk-front@oak", "monitor", "lamp@on", "mug", "chair"]) deskShape.blit(full[k], 0, 0);
save("hover-desk", paintHoverOutline(deskShape));
const bedShape = new PixelCanvas(scene.width, scene.height);
for (const k of ["bed", "pillow", "quilt-flat@lilac-check"]) bedShape.blit(full[k], 0, 0);
save("hover-bed", paintHoverOutline(bedShape));

writeFileSync(path.join(OUT, "manifest.json"), JSON.stringify({ width: scene.width, height: scene.height, textures: manifest }, null, 1));

/* ---------------- composites for review (mirrors the runtime draw order) ---------------- */

function composite(state: { window: "sunset" | "night"; lamp: boolean; strings: boolean; bedding: string; desk: string; prints: string; activity: ActivityId; appearance: Appearance; frame?: number }) {
  const out = new PixelCanvas(scene.width, scene.height);
  const sleeping = state.activity === "sleep";
  const amb = options.window.find((w) => w.id === state.window)!;
  const ambient = rgba(state.lamp ? amb.ambient : amb.ambientLampOff);
  const layer = (key: string, blend: "normal" | "add" | "multiply" = "normal") => {
    const c = full[key];
    if (!c) throw new Error("missing " + key);
    for (let i = 0; i < c.w * c.h; i++) {
      const a = c.data[i * 4 + 3] / 255;
      if (!a) continue;
      for (let k = 0; k < 3; k++) {
        const d = out.data[i * 4 + k];
        const s = c.data[i * 4 + k];
        if (blend === "normal") out.data[i * 4 + k] = s * a + d * (1 - a);
        else if (blend === "add") out.data[i * 4 + k] = Math.min(255, d + s * a);
        else out.data[i * 4 + k] = d * ((s / 255) * (ambient[k] / 255) * a + (1 - a));
      }
      if (blend === "normal") out.data[i * 4 + 3] = Math.max(out.data[i * 4 + 3], c.data[i * 4 + 3]);
    }
  };
  const ch = renderCharacter(state.appearance, state.activity, state.frame ?? 0, { lampOn: state.lamp });
  for (const l of scene.layers) {
    switch (l.id) {
      case "sky":
        layer(`sky@${state.window}`);
        break;
      case "prints":
        layer(`prints@${state.prints}`);
        break;
      case "string-lights":
        layer(`string-lights@${state.strings ? "on" : "off"}`);
        break;
      case "lamp":
        layer(`lamp@${state.lamp ? "on" : "off"}`);
        break;
      case "screen": {
        const key = state.activity === "type" ? "screen@code-0" : state.activity === "sleep" ? "screen@off" : "screen@wallpaper";
        out.blit(full[key] ?? screens.find((s) => s[0] === key)![1], scene.screen.x, scene.screen.y);
        break;
      }
      case "desk-back":
        layer(`desk-back@${state.desk}`);
        break;
      case "desk-front":
        layer(`desk-front@${state.desk}`);
        break;
      case "quilt-flat":
        if (!sleeping) layer(`quilt-flat@${state.bedding}`);
        break;
      case "quilt-sleep":
        if (sleeping) layer(`quilt-sleep@${state.bedding}-0`);
        break;
      case "character":
        out.blit(ch.canvas, ch.x, ch.y);
        break;
      case "lamp-rim":
        if (state.lamp) layer("lamp-rim@on", "add");
        break;
      case "ambient":
        layer("ambient", "multiply");
        break;
      case "window-glow":
        layer(`window-glow@${state.window}`, "add");
        break;
      case "lamp-glow":
        if (state.lamp) layer("lamp-glow@on", "add");
        break;
      case "string-glow":
        if (state.strings) layer("string-glow@on", "add");
        break;
      case "screen-glow":
        if (state.activity === "type") layer("screen-glow", "add");
        break;
      case "hover":
        break;
      default:
        layer(l.id);
    }
  }
  return out;
}

const base = { window: "sunset" as const, lamp: true, strings: true, bedding: "lilac-check", desk: "oak", prints: "dusk-peaks", appearance: DEFAULT_APPEARANCE };
toPng(composite({ ...base, activity: "type" }), path.join(PREVIEW, "room-type.png"), 3);
toPng(composite({ ...base, activity: "read", bedding: "sage-stripe", desk: "walnut", prints: "greenhouse" }), path.join(PREVIEW, "room-read.png"), 3);
toPng(composite({ ...base, activity: "write", frame: 2 }), path.join(PREVIEW, "room-write.png"), 3);
toPng(composite({ ...base, activity: "sleep", window: "night", lamp: false, bedding: "ember-patch", prints: "harbor" }), path.join(PREVIEW, "room-sleep-night.png"), 3);
toPng(composite({ ...base, activity: "relax", window: "night" }), path.join(PREVIEW, "room-relax-night.png"), 3);

console.log(`Wrote ${Object.keys(manifest).length} textures to ${OUT} and previews to ${PREVIEW}`);
