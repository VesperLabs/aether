import type { ItemDrop } from "../items/item-refs";
import type { ResourceLine } from "../items/gear-types";
import { resourcesOf, type Resource } from "../items/resource-lines";
import { MATERIAL_DROP_CHANCE, RARITY_DROP_CHANCE } from "../items/drop-rates";
import { BIOMES, type BiomeId } from "./biomes";

/** A line of crafting resource an actor can drop. Metal drops as ore, for a smith to smelt. */
export type MaterialDropKind = Exclude<ResourceLine, "ingot" | "bar">;

/**
 * A line of resources an actor drops: each item at its rarity's odds (`MATERIAL_DROP_CHANCE` for
 * the common one, `RARITY_DROP_CHANCE` for rarer finds like silver ore and gems). Name `chance`
 * to make the common item drop more or less often there. Which item comes from the actor's level
 * (a level 3 bat drops copper ore, sometimes silver), so no actor names one.
 */
export type MaterialDrop =
  | MaterialDropKind
  | { readonly line: MaterialDropKind; readonly chance: number };

/** How many of a common material one drop is; a rarer find is one. */
const COMMON_AMOUNT = [1, 2] as const;
const RARE_AMOUNT = [1, 1] as const;

/** Levels per gear tier: tier 1 is level 1, tier 2 level 9 (see `ItemDefinition.tier`). */
const LEVELS_PER_TIER = 8;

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
 * How often an item drops next to the others of its rarity in its line: its own weight, halved
 * for each tier a rarer find sits below the actor's (silver from a gold-tier mob).
 */
function dropWeight(resource: Resource, level: number): number {
  if (resource.rarity === "common") return resource.dropWeight;
  return resource.dropWeight * 0.5 ** Math.max(0, actorTier(level) - resource.tier);
}

/** Shares a "1 in N" over `items` by their `dropWeight`, each item its own entry. */
function shareOdds(
  items: Resource[],
  chance: number,
  amount: ItemDrop["amount"],
  level: number,
): ItemDrop[] {
  const weight = (resource: Resource) => dropWeight(resource, level);
  const total = items.reduce((sum, resource) => sum + weight(resource), 0);
  return items.map((resource) => ({
    item: resource.key as ItemDrop["item"],
    chance: Math.round((chance * total) / weight(resource)),
    amount,
  }));
}

/**
 * An actor's material drops as drop table entries for its level: its biome's lines, then its
 * own `materials` (a line named again takes the later odds).
 */
export function materialDrops(
  actor: { biome?: BiomeId; materials?: readonly MaterialDrop[] },
  level: number,
): ItemDrop[] {
  const lines = new Map<MaterialDropKind, number>();
  for (const drop of [
    ...((actor.biome && BIOMES[actor.biome]) || []),
    ...(actor.materials ?? []),
  ]) {
    if (typeof drop === "string") lines.set(drop, lines.get(drop) ?? MATERIAL_DROP_CHANCE);
    else lines.set(drop.line, drop.chance);
  }
  return [...lines].flatMap(([line, commonChance]) => {
    const items = materialsForLevel(line, level);
    const rarities = [...new Set(items.map((resource) => resource.rarity))];
    return rarities.flatMap((rarity) => {
      const common = rarity === "common";
      const group = items.filter((resource) => resource.rarity === rarity);
      const chance = common ? commonChance : RARITY_DROP_CHANCE[rarity];
      return shareOdds(group, chance, common ? COMMON_AMOUNT : RARE_AMOUNT, level);
    });
  });
}
