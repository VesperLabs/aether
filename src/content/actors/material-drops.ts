import type { ItemDrop } from "../items/item-refs";
import type { ResourceLine } from "../items/gear-types";
import { resourcesOf, type Resource } from "../items/resource-lines";
import { BIOMES, type BiomeId } from "./biomes";

/** A line of crafting resource an actor can drop. Metal drops as ore, for a smith to smelt. */
export type MaterialDropKind = Exclude<ResourceLine, "ingot" | "bar">;

/**
 * The resources an actor drops, by line, each a "1 in N" chance. Which item comes from its level
 * and luck (a level 3 bat drops copper ore, sometimes silver), so no actor names one.
 */
export type MaterialDrops = { readonly [K in MaterialDropKind]?: number };

/** How many of a material one drop is. */
const MATERIAL_AMOUNT = [1, 2] as const;

/** Levels per gear tier: tier 1 is level 1, tier 2 level 9 (see `ItemDefinition.tier`). */
const LEVELS_PER_TIER = 8;

/** How often a drop of a line is each rarity: precious ore is one in nine. */
const RARITY_WEIGHT: Partial<Record<Resource["rarity"], number>> = {
  common: 8,
  rare: 1,
  unique: 1,
};

/**
 * What a drop of `line` from an actor of `level` can be: the common item of its tier (or the
 * highest made below it), and every rarer one made up to its tier, so a gold-tier mob still drops
 * silver now and then. Gems all sit at tier 1, so every kind drops anywhere.
 */
export function materialsForLevel(line: MaterialDropKind, level: number): Resource[] {
  const tier = actorTier(level);
  const made = resourcesOf(line).filter((resource) => resource.tier <= tier);
  const topCommon = made.filter((resource) => resource.rarity === "common").at(-1)?.tier;
  return made.filter((resource) => resource.rarity !== "common" || resource.tier === topCommon);
}

const actorTier = (level: number) => Math.floor((Math.max(1, level) - 1) / LEVELS_PER_TIER) + 1;

/**
 * How often an item drops next to the others its line can give: its rarity's weight times its
 * own, halved for each tier it sits below the actor's (silver from a gold-tier mob).
 */
function dropWeight(resource: Resource, level: number): number {
  const below = Math.max(0, actorTier(level) - resource.tier);
  const rarity = resource.rarity === "common" ? 1 : 0.5 ** below;
  return (RARITY_WEIGHT[resource.rarity] ?? 1) * resource.dropWeight * rarity;
}

/**
 * An actor's material drops as drop table entries for its level: its biome's, with its own
 * `materials` over them line by line. A line's "1 in N" is shared out over what it can drop by
 * `RARITY_WEIGHT`, each item its own entry.
 */
export function materialDrops(
  actor: { biome?: BiomeId; materials?: MaterialDrops },
  level: number,
): ItemDrop[] {
  const table = { ...(actor.biome && BIOMES[actor.biome]), ...actor.materials };
  return Object.entries(table).flatMap(([line, chance]) => {
    const items = materialsForLevel(line as MaterialDropKind, level);
    const weight = (resource: Resource) => dropWeight(resource, level);
    const total = items.reduce((sum, resource) => sum + weight(resource), 0);
    return items.map((resource) => ({
      item: resource.key as ItemDrop["item"],
      chance: Math.round((chance * total) / weight(resource)),
      amount: MATERIAL_AMOUNT,
    }));
  });
}
