/**
 * Contact sheet of several appearances across every activity, rendered with the
 * exact same layers as the room. Used to inspect hands vs props, hats vs hair,
 * body vs chair and sleeper vs quilt.   npx tsx scripts/character-sheet.ts
 */
import { writeFileSync, mkdirSync } from "node:fs";
import { PNG } from "pngjs";
import { PixelCanvas } from "../src/art/pixel";
import { renderCharacter } from "../src/art/character/render";
import { DEFAULT_APPEARANCE, type Appearance } from "../src/art/character/appearance";
import { ACTIVITIES, POSES } from "../src/art/character/poses";

const looks: Appearance[] = [
  DEFAULT_APPEARANCE,
  { ...DEFAULT_APPEARANCE, skin: "deep", hairStyle: "curly", hairColor: "black", cap: true, capColor: "tomato", headphones: true, headphonesColor: "cream", glasses: "round", facialHair: "beard", top: "sweater", topColor: "mustard", bottom: "joggers", bottomColor: "charcoal" },
  { ...DEFAULT_APPEARANCE, skin: "porcelain", hairStyle: "long", hairColor: "auburn", cap: false, headphones: true, headphonesColor: "lilac", glasses: "square", facialHair: "none", top: "tee", topColor: "forest", bottom: "shorts", bottomColor: "denim" },
  { ...DEFAULT_APPEARANCE, skin: "olive", hairStyle: "bun", hairColor: "lilac", cap: true, capColor: "sage", headphones: false, glasses: "none", facialHair: "none", top: "flannel", topColor: "plum", bottom: "jeans", bottomColor: "denim" },
  { ...DEFAULT_APPEARANCE, skin: "brown", hairStyle: "buzz", hairColor: "silver", cap: false, headphones: false, glasses: "round", facialHair: "mustache", top: "hoodie", topColor: "navy", bottom: "joggers", bottomColor: "olive" },
];
const cellW = 156, cellH = 116, S = 3;
const sheet = new PixelCanvas(cellW * ACTIVITIES.length, cellH * looks.length);
sheet.rect(0, 0, sheet.w, sheet.h, "#3d3158");
looks.forEach((a, row) => ACTIVITIES.forEach((act, col) => {
  const f = renderCharacter(a, act, act === "read" ? 4 : 1, { lampOn: true });
  const b = POSES[act].bounds;
  sheet.rect(col * cellW + 1, row * cellH + 1, cellW - 2, cellH - 2, (row + col) % 2 ? "#4a3d6a" : "#44385f");
  sheet.blit(f.canvas, col * cellW + Math.floor((cellW - b.w) / 2), row * cellH + Math.floor((cellH - b.h) / 2));
}));
const png = new PNG({ width: sheet.w * S, height: sheet.h * S });
for (let y = 0; y < sheet.h * S; y++) for (let x = 0; x < sheet.w * S; x++) {
  const s = (Math.floor(y / S) * sheet.w + Math.floor(x / S)) * 4, d = (y * sheet.w * S + x) * 4;
  for (let k = 0; k < 4; k++) png.data[d + k] = sheet.data[s + k];
}
mkdirSync("art-preview", { recursive: true });
writeFileSync("art-preview/character-sheet.png", PNG.sync.write(png));
console.log("art-preview/character-sheet.png");
