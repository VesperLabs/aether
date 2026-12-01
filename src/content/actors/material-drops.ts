import type { ItemDrop } from "../items/item-refs";
import { materialItems } from "../items/material";
import { oreItems } from "../items/ore";
import { BIOMES, type BiomeId } from "./biomes";

/** A kind of crafting material an actor can drop. Metal drops as ore, for a smith to smelt. */
export type MaterialDropKind = "ore" | "wood" | "cloth" | "leather";

/**
 * The materials an actor drops, by kind, each a "1 in N" chance. Which grade comes from its level
 * (a level 3 bat drops copper ore, a level 25 golem mithril), so no actor names a grade.
 */
export type MaterialDrops = { readonly [K in MaterialDropKind]?: number };

/** How many of a material one drop is. */
const MATERIAL_AMOUNT = [1, 2] as const;

/** Levels per gear tier: tier 1 is level 1, tier 2 level 9 (see `ItemDefinition.tier`). */
const LEVELS_PER_TIER = 8;

type Grade = { tier: number; material?: string };

/** Each kind's grades, lowest tier first. */
const GRADES: Record<MaterialDropKind, [string, Grade][]> = {
  ore: Object.entries(oreItems.common as Record<string, Grade>),
  wood: [],
  cloth: [],
  leather: [],
};
for (const [key, grade] of Object.entries(materialItems.common as Record<string, Grade>)) {
  const kind = grade.material as MaterialDropKind;
  if (kind !== "ore" && GRADES[kind]) GRADES[kind].push([key, grade]);
}

/** The grade of `kind` an actor of `level` drops: its tier's, or the highest made below it. */
export function materialForLevel(kind: MaterialDropKind, level: number): string | undefined {
  const tier = Math.floor((Math.max(1, level) - 1) / LEVELS_PER_TIER) + 1;
  const made = GRADES[kind].filter(([, grade]) => grade.tier <= tier);
  return made.at(-1)?.[0];
}

/**
 * An actor's material drops as drop table entries for its level: its biome's, with its own
 * `materials` over them kind by kind.
 */
export function materialDrops(
  actor: { biome?: BiomeId; materials?: MaterialDrops },
  level: number,
): ItemDrop[] {
  const table = { ...(actor.biome && BIOMES[actor.biome]), ...actor.materials };
  return Object.entries(table).flatMap(([kind, chance]) => {
    const key = materialForLevel(kind as MaterialDropKind, level);
    return key ? [{ item: key as ItemDrop["item"], chance, amount: MATERIAL_AMOUNT }] : [];
  });
}
