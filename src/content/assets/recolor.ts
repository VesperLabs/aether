/**
 * A recolour: an item's own colours over another texture's art, gradient-mapped so the art keeps
 * its light and shine (a multiply tint muddies it). `scripts/recolor-items.ts` bakes each one.
 */
export type Recolor = readonly [shadow: string, mid: string, highlight: string];

/**
 * The texture an item's recolour is baked to: its source's kind and the item's key, so the file
 * names the item it is for (`weapon-sword-short` for `squiresBlade` is `weapon-squires-blade`).
 */
export function recolorTexture(sourceTexture: string, itemKey: string) {
  const kind = sourceTexture.split("-")[0];
  return `${kind}-${itemKey.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`;
}
