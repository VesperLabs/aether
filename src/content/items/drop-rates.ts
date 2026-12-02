import { ITEM_CATALOG } from "./item-catalog";
import type { ItemDrop } from "./item-refs";
import { readRef } from "./item-refs";
import type { ItemRarity } from "./item-types";

/**
 * How often a kill drops something of each rarity, as "1 in N" kills before magic find. The one
 * place to tune drop odds: world gear, cards, gems, precious ore and any drop that names no
 * `chance` read it, so a rare gem is exactly as rare as rare gear.
 */
export const RARITY_DROP_CHANCE = {
  common: 25,
  magic: 90,
  rare: 300,
  pristine: 1200,
  unique: 1800,
  set: 3600,
} as const satisfies Record<ItemRarity, number>;

/** How often a kill drops a common crafting material of a line its actor drops (copper ore). */
export const MATERIAL_DROP_CHANCE = 6;

/** A drop as written: its `chance` is its item's rarity's unless it names one. */
export type DropEntry = Omit<ItemDrop, "chance"> & { readonly chance?: number };

/** A drop with its chance filled in from its item's rarity when it names none. */
export function withChance(drop: DropEntry): ItemDrop {
  if (drop.chance !== undefined) return drop as ItemDrop;
  const rarity = ITEM_CATALOG[readRef(drop.item).key]?.rarity ?? "common";
  return { ...drop, chance: RARITY_DROP_CHANCE[rarity] };
}
