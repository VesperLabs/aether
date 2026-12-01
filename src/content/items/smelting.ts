import { getResource, RESOURCES, type ResourceKey } from "./resource-lines";

/** How much ore one ingot or bar takes. */
export const ORE_PER_INGOT = 2;

/** Gold a smith asks to smelt one ingot, per tier of the ore. */
const SMELT_GOLD_PER_TIER = 5;

/** The ingot or bar an ore smelts into. Undefined for anything that isn't ore. */
export function smeltsInto(oreKey: string | undefined): ResourceKey | undefined {
  return getResource(oreKey)?.smeltsInto;
}

/** The ore an ingot or bar is smelted from. Undefined for anything no ore smelts into. */
export function oreFor(ingotKey: string | undefined): ResourceKey | undefined {
  return RESOURCES.find((resource) => ingotKey && resource.smeltsInto === ingotKey)?.key;
}

/** Gold to smelt one ingot out of this ore. */
export function smeltPrice(oreKey: string): number {
  return (getResource(oreKey)?.tier ?? 1) * SMELT_GOLD_PER_TIER;
}
