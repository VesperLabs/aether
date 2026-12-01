import { gearFamilies } from "./gear-data";
import type { FamilyDefinition } from "./gear-types";
import { resourcesOf, type ResourceKey } from "./resource-lines";
import { oreFor } from "./smelting";

/**
 * What a piece of gear is made of, and breaks back down into: the item of its family's line (or
 * its tier's own, a wooden shield's) at its tier, the common one when the line has several. Uniques
 * and sets share their family and tier, so theirs too. Undefined for gear made of nothing (glasses,
 * bags), or a tier whose item hasn't been made yet.
 */
export function coreMaterial(item: { base?: string; tier?: number }): ResourceKey | undefined {
  const family = (gearFamilies as Record<string, FamilyDefinition>)[item.base ?? ""];
  if (!family || !item.tier) return undefined;
  const line = family.tiers[item.tier - 1]?.material ?? family.material;
  if (!line) return undefined;
  return resourcesOf(line).find((resource) => resource.tier === item.tier)?.key;
}

/**
 * What a piece of gear leaves when it breaks: its core material, or for smelted metal the ore it
 * came from, so a smith has to smelt it again (a broken gold ring leaves Gold Ore).
 */
export function salvageMaterial(item: { base?: string; tier?: number }): string | undefined {
  const core = coreMaterial(item);
  return oreFor(core) ?? core;
}
