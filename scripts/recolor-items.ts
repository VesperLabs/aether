/**
 * Bakes every recoloured item's texture (see `Recolor` in `src/content/assets/recolor.ts`): its
 * source art, the whole sheet, gradient-mapped to the item's own shadow, mid and highlight, so it
 * keeps the art's light and shine. Written beside the source, named for the item.
 *
 * Run: npm run recolors     Check they're current: npm run recolors -- --check
 */
import fs from "node:fs";
import path from "node:path";
import { PNG } from "pngjs";
import { ITEM_CATALOG } from "../src/content/items/item-catalog";
import { recolorVariants } from "../src/content/assets/recolor-assets";

const publicDir = path.join(import.meta.dirname, "../public");

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const lerp = (a: number[], b: number[], t: number) => a.map((v, i) => v + (b[i]! - v) * t);
const lum = (d: Buffer, i: number) => 0.299 * d[i]! + 0.587 * d[i + 1]! + 0.114 * d[i + 2]!;

/** The art with its light kept and its hue replaced by `ramp`, darkest pixel to lightest. */
function recolor(art: PNG, ramp: readonly string[]) {
  let min = 255;
  let max = 0;
  for (let i = 0; i < art.data.length; i += 4) {
    if (!art.data[i + 3]) continue;
    min = Math.min(min, lum(art.data, i));
    max = Math.max(max, lum(art.data, i));
  }
  const [shadow, mid, highlight] = ramp.map(rgb) as [number[], number[], number[]];
  const out = new PNG({ width: art.width, height: art.height });
  for (let i = 0; i < art.data.length; i += 4) {
    const alpha = art.data[i + 3]!;
    if (!alpha) continue;
    const t = (lum(art.data, i) - min) / Math.max(1, max - min);
    const color = t < 0.5 ? lerp(shadow, mid, t * 2) : lerp(mid, highlight, (t - 0.5) * 2);
    out.data.set([...color.map(Math.round), alpha], i);
  }
  return PNG.sync.write(out);
}

const isCheck = process.argv.includes("--check");
const stale: string[] = [];
let baked = 0;
for (const item of Object.values(ITEM_CATALOG)) {
  if (!item.recolor) continue;
  const variants = recolorVariants(item);
  if (!variants.length) throw new Error(`${item.key}: no texture called ${item.recolorFrom}`);
  for (const { source, baked: asset } of variants) {
    const from = path.join(publicDir, source.src);
    const to = path.join(publicDir, asset.src);
    /* Never over the art it was baked from */
    if (from === to) throw new Error(`${item.key}: ${asset.texture} would overwrite ${source.src}`);
    const next = recolor(PNG.sync.read(fs.readFileSync(from)), item.recolor);
    if (isCheck) {
      if (!fs.existsSync(to) || !fs.readFileSync(to).equals(next)) stale.push(asset.texture);
    } else {
      fs.writeFileSync(to, next);
      baked++;
    }
  }
}
if (isCheck && stale.length) {
  console.error(`Recolours out of date (${stale.join(", ")}). Run \`npm run recolors\`.`);
  process.exit(1);
}
if (!isCheck) console.log(`Baked ${baked} recoloured textures`);
