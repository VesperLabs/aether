import { fitsInventorySlot } from "./constants";
import { setBagItem } from "./edit";
import { findBagItemBySlot } from "./lookup";
import { withSlot } from "./slots";
import type { InventoryItem, InventoryState, MoveEndpoint } from "./types";

/**
 * Where a keeper's made item lands when it is dragged out (spellcraft's merge, the forge's piece):
 * the slot it was dropped on, if that slot is empty.
 */
/** The state with `item` in the empty slot `to` names; null when it names none, or a full one. */
export function placeAt(
  state: InventoryState,
  to: MoveEndpoint | null | undefined,
  item: InventoryItem,
): InventoryState | null {
  const slot = to?.slot;
  if (slot === null || slot === undefined) return null;
  switch (to?.location) {
    case "inventory": {
      /* The inventory array only grows as far as its last item: a free slot past it still counts */
      const index = Number(slot);
      if (!fitsInventorySlot(index, item) || state.inventory[index]) return null;
      return { ...state, inventory: withSlot(state.inventory, index, item) };
    }
    case "bag": {
      const bag = state.inventory.find((entry) => entry?.id === to.bagId);
      const index = Number(slot);
      if (!(index >= 0 && index < (bag?.items?.length ?? 0))) return null;
      if (findBagItemBySlot(state.inventory, to.bagId, index)) return null;
      const inventory = setBagItem(state.inventory, to.bagId, index, item);
      return inventory && { ...state, inventory };
    }
    case "abilities":
      if (!(String(slot) in state.abilities) || state.abilities[slot]) return null;
      return { ...state, abilities: withSlot(state.abilities, slot, item) };
    default:
      return null;
  }
}
