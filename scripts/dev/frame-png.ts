import { writeFileSync } from "node:fs";
import { PNG } from "pngjs";
import { renderCharacter } from "../../src/art/character/render";
import { DEFAULT_APPEARANCE } from "../../src/art/character/appearance";
import type { ActivityId } from "../../src/art/character/poses";
const act = (process.argv[2] ?? "type") as ActivityId;
const f = renderCharacter({ ...DEFAULT_APPEARANCE, topColor: "mustard" }, act, 0);
const c = f.canvas, S = 6;
const png = new PNG({ width: c.w * S, height: c.h * S });
for (let y = 0; y < c.h * S; y++) for (let x = 0; x < c.w * S; x++) {
  const s = (Math.floor(y / S) * c.w + Math.floor(x / S)) * 4, d = (y * c.w * S + x) * 4;
  const a = c.data[s + 3];
  const bg = ((Math.floor(x / S) + Math.floor(y / S)) % 2) ? 70 : 90;
  for (let k = 0; k < 3; k++) png.data[d + k] = a ? c.data[s + k] : bg;
  png.data[d + 3] = 255;
}
writeFileSync("art-preview/frame.png", PNG.sync.write(png));
