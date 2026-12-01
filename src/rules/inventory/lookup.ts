import { INVENTORY_SLOTS, MAX_INVENTORY_ITEMS } from "./constants";
import type { InventoryItem, ItemSlotValue } from "./types";

export interface FoundSlot {
  item: ItemSlotValue;
  slotName: string | null;
}

export interface FoundBagItem {
  item: ItemSlotValue;
  slotName: number | null;
}

/** The equipped item with this id and the slot it is in. */
export function findEquipmentById(
  equipment: Record<string, ItemSlotValue> | undefined,
  id: string | undefined,
): FoundSlot {
  const [slotName, item] = Object.entries(equipment ?? {}).find(
    ([_, slotItem]) => slotItem?.id === id,
  ) || [null, null];
  return { item, slotName };
}

/** The ability (spell or stackable) with this id and the slot it is in. */
export function findAbilityById(
  abilities: Record<string, ItemSlotValue> | undefined,
  id: string | undefined,
): FoundSlot {
  return findEquipmentById(abilities, id);
}

/** The inventory item with this id (not items inside bags). */
export function findInventoryItemById(
  inventory: ItemSlotValue[] | undefined,
  id: string | undefined,
): ItemSlotValue {
  let returnItem: ItemSlotValue = null;
  for (let i = 0; i < (inventory?.length ?? 0); i++) {
    if (inventory?.[i]?.id === id) {
      returnItem = inventory?.[i];
      break;
    }
  }
  return returnItem;
}

/** The item with this id inside the first bag in the inventory that has it, and its slot in that bag. */
export function findBagItemById(
  inventory: ItemSlotValue[] | undefined,
  id: string | undefined,
): FoundBagItem {
  const { bagIndex, slotIndex } = locateBagItem(inventory, id);
  if (bagIndex === -1) return { slotName: null, item: null };
  return { slotName: slotIndex, item: inventory?.[bagIndex]?.items?.[slotIndex] ?? null };
}

/** The item at a slot of the bag with this id. */
export function findBagItemBySlot(
  inventory: ItemSlotValue[] | undefined,
  bagId: string | null | undefined,
  slot: number | string | null | undefined,
): ItemSlotValue {
  const bag = inventory?.find((entry) => entry?.id === bagId);
  return bag?.items?.[slot as number];
}

/** The first bag slot that is empty or already holds the same item (for stacking). */
export function findOpenBagSlot(
  inventory: ItemSlotValue[] | undefined,
  bagId: string | null | undefined,
  item: InventoryItem | null | undefined,
): number | undefined {
  const bag = inventory?.find((entry) => entry?.id === bagId);
  const bagItems = bag?.items ?? [];
  const size = Math.max(bagItems.length, bag?.space ?? 0, bag?.items ? 0 : 1);
  let openSlot: number | undefined;
  for (let i = 0; i < size; i++) {
    // Item found (stackable)
    if (bagItems[i]?.id === item?.id) {
      openSlot = i;
      break;
    }
    // New item
    if (!bagItems[i]?.id) {
      openSlot = i;
      break;
    }
  }
  return openSlot;
}

/** The first bag in the inventory with room for this item, and the slot it would go in. Bags don't go in bags. */
export function findFirstOpenBag(
  inventory: ItemSlotValue[] | undefined,
  item: InventoryItem | null | undefined,
): { bagId: string; slot: number } | null {
  if (item?.base === "bag") return null;
  for (const entry of inventory ?? []) {
    if (entry?.base !== "bag" || !entry.id) continue;
    const slot = findOpenBagSlot(inventory, entry.id, item);
    if (slot !== undefined) return { bagId: entry.id, slot };
  }
  return null;
}

/** Where `findBagItemById` found its item: which inventory slot holds the bag, and the slot in it. */
export function locateBagItem(inventory: ItemSlotValue[] | undefined, id: string | undefined) {
  let bagIndex = -1;
  let slotIndex = -1;
  for (let b = 0; b < (inventory?.length ?? 0); b++) {
    const entry = inventory?.[b];
    if (entry?.base !== "bag") continue;
    const i = entry.items?.findIndex((x) => x?.id === id) ?? -1;
    if (i !== -1) {
      bagIndex = b;
      slotIndex = i;
      break;
    }
  }
  return { bagIndex, slotIndex };
}

/**
 * Whether there's no free slot for `item`: a bag takes a bag slot or a main one, anything else a
 * main one. Without an item, whether the main slots are full.
 */
export function isInventoryFull(
  inventory: ItemSlotValue[] | undefined,
  item?: { base?: string } | null,
): boolean {
  return firstFreeSlot(inventory, item) === undefined;
}

/** The first free inventory index `item` may go in (see `isInventoryFull`). */
export function firstFreeSlot(
  inventory: ItemSlotValue[] | undefined,
  item?: { base?: string } | null,
): number | undefined {
  const free = (from: number, to: number) => {
    for (let i = from; i < to; i++) if (!inventory?.[i]?.id) return i;
    return undefined;
  };
  /* A bag goes in a bag slot first, then a main one */
  const bagSlot = item?.base === "bag" ? free(MAX_INVENTORY_ITEMS, INVENTORY_SLOTS) : undefined;
  return bagSlot ?? free(0, MAX_INVENTORY_ITEMS);
}
