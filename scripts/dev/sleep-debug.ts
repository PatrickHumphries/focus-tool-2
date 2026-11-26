import { writeFileSync } from "node:fs";
import { PNG } from "pngjs";
import { PixelCanvas } from "../../src/art/pixel";
import { renderCharacter } from "../../src/art/character/render";
import { DEFAULT_APPEARANCE } from "../../src/art/character/appearance";
import { paintQuiltSleep, paintBed, paintPillow } from "../../src/art/room/furniture";
import opts from "../../src/art/data/room-options.json";
const b = opts.bedding[0];
const out = new PixelCanvas(480, 270);
out.rect(0, 0, 480, 270, "#3a3050");
out.blit(paintBed(), 0, 0); out.blit(paintPillow(), 0, 0);
const ch = renderCharacter(DEFAULT_APPEARANCE, "sleep", 0);
out.blit(ch.canvas, ch.x, ch.y);
const q = paintQuiltSleep(b.pattern, b.colors, 0);
out.blit(q, 0, 0);
for (let y = 0; y < ch.canvas.h; y++) for (let x = 0; x < ch.canvas.w; x++) {
  const sx = x + ch.x, sy = y + ch.y;
  if (ch.canvas.alpha(x, y) && sx < 428 && !q.alpha(sx, sy)) out.set(sx, sy, "#ff0000");
}
const c = out.crop(320, 130, 160, 90), S = 6;
const png = new PNG({ width: c.w * S, height: c.h * S });
for (let y = 0; y < c.h * S; y++) for (let x = 0; x < c.w * S; x++) {
  const s = (Math.floor(y / S) * c.w + Math.floor(x / S)) * 4, d = (y * c.w * S + x) * 4;
  for (let k = 0; k < 4; k++) png.data[d + k] = c.data[s + k];
}
writeFileSync("art-preview/sleep-debug.png", PNG.sync.write(png));
