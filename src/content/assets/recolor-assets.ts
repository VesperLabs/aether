import { ITEM_CATALOG, type CatalogItem } from "../items/item-catalog";
import { assetList1 } from "./asset-list-1";
import { assetList2 } from "./asset-list-2";
import { assetList3 } from "./asset-list-3";
import { assetList4 } from "./asset-list-4";
import { jewelleryAssets } from "./asset-list-jewellery";

/** Every texture drawn from its own art: the ones a recolour is baked from. */
export const baseAssets = [
  ...assetList1,
  ...assetList2,
  ...assetList3,
  ...assetList4,
  ...jewelleryAssets,
];

type Asset = (typeof baseAssets)[number];

/**
 * A recoloured item's baked textures, one per variant of its source art: worn gear has one per
 * body (`human-helmet-armet`), so its recolour does too (`human-helmet-squires-helm`). Each is the
 * source's entry, frames and all, under the item's name, in a file of that name beside the source's.
 */
export function recolorVariants(item: CatalogItem) {
  const from = item.recolorFrom;
  if (!from) return [];
  return baseAssets
    .filter((asset) => asset.texture === from || asset.texture.endsWith(`-${from}`))
    .map((source) => {
      const texture = source.texture.replace(from, item.texture);
      /* Named for its own texture, never the source's file: sources may share one art file */
      const src = source.src.replace(/[^/]+\.png$/, `${texture}.png`);
      /* Shaped as its source: the same frames, under a name the source list doesn't spell out */
      return { source, baked: { ...source, texture, src } as Asset };
    });
}

/** Every recoloured item's baked textures (see `Recolor`). */
export const recolorAssets = Object.values(ITEM_CATALOG).flatMap((item) =>
  recolorVariants(item).map(({ baked }) => baked),
);
