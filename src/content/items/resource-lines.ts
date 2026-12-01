import type { ResourceLine } from "./gear-types";
import type { ItemRarity } from "./item-types";
import { resourceItems } from "./resources";

/** A resource as its line knows it. */
export interface Resource {
  key: ResourceKey;
  line: ResourceLine;
  tier: number;
  rarity: ItemRarity;
  smeltsInto?: ResourceKey;
  /** How often it drops next to others of its rarity: 1, less for the rarest of them. */
  dropWeight: number;
}

type Table = typeof resourceItems;
export type ResourceKey = { [R in keyof Table]: keyof Table[R] & string }[keyof Table];

/** Every resource, lowest tier first within its line. */
export const RESOURCES: readonly Resource[] = (
  Object.entries(resourceItems) as [
    ItemRarity,
    Record<string, Omit<Resource, "key" | "rarity" | "dropWeight"> & { dropWeight?: number }>,
  ][]
)
  .flatMap(([rarity, items]) =>
    Object.entries(items).map(([key, item]) => ({
      key: key as ResourceKey,
      line: item.line,
      tier: item.tier,
      rarity,
      dropWeight: item.dropWeight ?? 1,
      ...(item.smeltsInto && { smeltsInto: item.smeltsInto }),
    })),
  )
  .sort((a, b) => a.tier - b.tier);

/** The resource a key names, or undefined for anything that isn't one. */
export function getResource(key: string | undefined): Resource | undefined {
  return RESOURCES.find((resource) => resource.key === key);
}

/** The resources of a line. */
export function resourcesOf(line: ResourceLine): Resource[] {
  return RESOURCES.filter((resource) => resource.line === line);
}
