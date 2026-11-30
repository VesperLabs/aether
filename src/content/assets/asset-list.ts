import { baseAssets, recolorAssets } from "./recolor-assets";

/** Order matters: lookups return the first match, and the first entry is the fallback. */
export const assetList = [...baseAssets, ...recolorAssets] as const;
