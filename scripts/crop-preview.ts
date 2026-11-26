// Dev helper: crop + upscale a region of an art-preview PNG for close inspection.
// usage: tsx scripts/crop-preview.ts <in> <out> x y w h scale
import { readFileSync, writeFileSync } from "node:fs";
import { PNG } from "pngjs";
const [inp, out, xs, ys, ws, hs, ss] = process.argv.slice(2);
const src = PNG.sync.read(readFileSync(inp));
const [x0, y0, w, h, s] = [xs, ys, ws, hs, ss].map(Number);
const dst = new PNG({ width: w * s, height: h * s });
for (let y = 0; y < h * s; y++) for (let x = 0; x < w * s; x++) {
  const sx = x0 + Math.floor(x / s), sy = y0 + Math.floor(y / s);
  const si = (sy * src.width + sx) * 4, di = (y * w * s + x) * 4;
  for (let k = 0; k < 4; k++) dst.data[di + k] = src.data[si + k];
}
writeFileSync(out, PNG.sync.write(dst));
