/** How many slots the main inventory holds. */
export const MAX_INVENTORY_ITEMS = 32;

/** Small bag-only slots after the main ones: inventory indexes 32 to 35 hold bags and nothing else. Bags may sit in main slots too. */
export const BAG_SLOTS = 4;

/** Every inventory index there is: the main slots, then the bag slots. */
export const INVENTORY_SLOTS = MAX_INVENTORY_ITEMS + BAG_SLOTS;

/** Whether an inventory index is one of the bag-only slots. */
const isBagSlot = (slot: number | string | null | undefined) =>
  Number(slot) >= MAX_INVENTORY_ITEMS && Number(slot) < INVENTORY_SLOTS;

/** Whether `item` may sit in inventory slot `slot`: anything in a main slot, only bags in a bag slot. */
export function fitsInventorySlot(
  slot: number | string | null | undefined,
  item: { base?: string } | null | undefined,
): boolean {
  const index = Number(slot);
  if (!(index >= 0 && index < INVENTORY_SLOTS)) return false;
  return !item || !isBagSlot(index) || item.base === "bag";
}

/** Shops sell at their listed price times this; players get the plain price back. */
export const SHOP_INFLATION = 4;

export const POTION_BASES = ["hpPotion", "mpPotion"];
export const CONSUMABLES_BASES = ["food", ...POTION_BASES];

/** Every equipment slot a character has, in the order the equipment menu draws them. */
export const EQUIPMENT_SLOTS = [
  "handRight",
  "handLeft",
  "helmet",
  "accessory",
  "pants",
  "armor",
  "gloves",
  "boots",
  "ring1",
  "ring2",
  "amulet",
] as const;

/** Every ability slot a character has, in action bar order. */
export const ABILITY_SLOTS = ["1", "2", "3", "4", "5", "6", "7"] as const;
