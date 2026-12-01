import type { MaterialDrops } from "./material-drops";

/**
 * Where actors live, and the crafting materials that living there drops: each kind a "1 in N"
 * chance, its grade from the actor's level. The one place to tune what the world drops; an actor
 * names its `biome`, and tweaks a kind with its own `materials` only when it must.
 */
export const BIOMES = {
  cave: { ore: 4, gem: 40 },
  mountain: { leather: 12 },
  forest: { wood: 4, leather: 15 },
  plains: { leather: 6 },
  graveyard: { cloth: 6 },
  waterway: { cloth: 8, ore: 10 },
} as const satisfies Record<string, MaterialDrops>;

export type BiomeId = keyof typeof BIOMES;
