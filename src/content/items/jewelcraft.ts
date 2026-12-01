import { gearFamilies, type TierKey } from "./gear-data";
import type { FamilyDefinition } from "./gear-types";
import { getResource } from "./resource-lines";

/** What a jeweller makes: a ring or an amulet. */
export type JewelKind = "ring" | "amulet";

/** Gold a jeweller asks per piece, per tier of the bar. */
const JEWEL_GOLD_PER_TIER = 40;

/** Whether this item is a bar a jeweller works: silver, gold or platinum. */
export const isBar = (key: string | undefined) => getResource(key)?.line === "bar";

/** Whether this item is a gem a jeweller sets. */
export const isGem = (key: string | undefined) => getResource(key)?.line === "gem";

/**
 * The piece a jeweller makes of a bar and a gem: the gem's family (`rubyRing`), or the plain one
 * without a gem, at the bar's tier. Undefined when the bar isn't one, the gem isn't one, or
 * that family has no such tier.
 */
export function jewelFor(
  kind: JewelKind,
  barKey: string | undefined,
  gemKey?: string | null,
): TierKey | undefined {
  const bar = getResource(barKey);
  if (bar?.line !== "bar") return undefined;
  if (gemKey && !isGem(gemKey)) return undefined;
  const familyKey = gemKey ? `${gemKey}${kind[0]!.toUpperCase()}${kind.slice(1)}` : kind;
  const family = (gearFamilies as Record<string, FamilyDefinition>)[familyKey];
  return family?.tiers[bar.tier - 1]?.key as TierKey | undefined;
}

/** Gold to make a piece out of this bar. */
export function jewelPrice(barKey: string): number {
  return (getResource(barKey)?.tier ?? 1) * JEWEL_GOLD_PER_TIER;
}
