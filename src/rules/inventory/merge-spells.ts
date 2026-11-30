import { ITEM_CATALOG } from "@/content";
import {
  addInventoryItem,
  deleteAbilityAtId,
  deleteBagItemAtId,
  deleteInventoryItemAtId,
} from "./edit";
import { findAbilityById, findBagItemById, findInventoryItemById } from "./lookup";
import { placeAt } from "./place-at";
import type { InventoryItem, InventoryState, MoveEndpoint } from "./types";

/** The key of the spell one tier above this one, if there is one. */
export function nextSpellTier(key: string | undefined): string | undefined {
  const spell = key ? ITEM_CATALOG[key] : undefined;
  if (spell?.type !== "spell") return undefined;
  return Object.values(ITEM_CATALOG).find(
    (item) => item.type === "spell" && item.base === spell.base && item.tier === spell.tier + 1,
  )?.key;
}

export type MergeResult =
  | {
      merged: true;
      state: InventoryState;
      item: InventoryItem;
      spent: [InventoryItem, InventoryItem];
    }
  | { merged: false; error?: string };

/** The item with this id the player has: loose, in a bag, or on the ability bar. */
const findCarried = (state: InventoryState, id: string) =>
  findInventoryItemById(state.inventory, id) ??
  findBagItemById(state.inventory, id).item ??
  findAbilityById(state.abilities, id).item;

/**
 * Two copies of a spell (same key, so same base and tier), carried loose or in bags, become one
 * of the next tier. It goes where it was dropped (`to`) if that slot is empty, else in the first
 * free inventory slot. `build` makes the new item from its key. Never changes `state`.
 */
export function mergeSpells(
  state: InventoryState,
  [firstId, secondId]: readonly [string, string],
  build: (key: string) => InventoryItem | null,
  to?: MoveEndpoint | null,
): MergeResult {
  if (firstId === secondId) return { merged: false, error: "Pick two different spells." };
  const first = findCarried(state, firstId);
  const second = findCarried(state, secondId);
  if (!first || !second) return { merged: false, error: "You need both spells." };
  if (first.type !== "spell" || first.key !== second.key) {
    return { merged: false, error: "Only two of the same spell can be merged." };
  }
  const nextKey = nextSpellTier(first.key);
  if (!nextKey) return { merged: false, error: `${first.name} can't go any higher.` };
  const item = build(nextKey);
  if (!item) return { merged: false };

  let { inventory, abilities } = state;
  for (const id of [firstId, secondId]) {
    if (findInventoryItemById(inventory, id)) inventory = deleteInventoryItemAtId(inventory, id);
    else if (findAbilityById(abilities, id).item) abilities = deleteAbilityAtId(abilities, id);
    else inventory = deleteBagItemAtId(inventory, id);
  }
  const placed = placeAt({ ...state, inventory, abilities }, to, item);
  return {
    merged: true,
    spent: [first, second] as [InventoryItem, InventoryItem],
    state: placed ?? { ...state, abilities, inventory: addInventoryItem(inventory, item) },
    item,
  };
}
