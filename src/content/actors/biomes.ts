import type { MaterialDrop } from "./material-drops";

/**
 * Where actors live, and the resource lines living there drops, each item at its rarity's odds
 * (see `MaterialDrop`). An actor names its `biome`, and adds its own `materials` only when it
 * must.
 */
export const BIOMES = {
  cave: ["ore", "gem"],
  mountain: ["hide"],
  forest: ["wood", "hide"],
  plains: ["hide"],
  graveyard: ["cloth"],
  waterway: ["cloth", "ore"],
} as const satisfies Record<string, readonly MaterialDrop[]>;

export type BiomeId = keyof typeof BIOMES;
