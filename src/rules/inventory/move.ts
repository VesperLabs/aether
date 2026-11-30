import { buyItem } from "./move-buy";
import { resolveMove } from "./move-resolve";
import { sellItem } from "./move-sell";
import { isSocketMove, socketCard } from "./socket";
import { transferItem } from "./move-transfer";
import {
  findAbilityById,
  findBagItemById,
  findEquipmentById,
  findInventoryItemById,
} from "./lookup";
import type {
  InventoryItem,
  InventoryState,
  MoveApplied,
  MoveContext,
  MoveOutcome,
  MoveRejected,
  MoveRequest,
  MoveResult,
} from "./types";

const applied = (state: InventoryState, outcome?: MoveOutcome): MoveApplied => ({
  moved: true,
  state,
  ...(outcome && { outcome }),
});
const rejected: MoveRejected = { moved: false };

/**
 * Moves an item from one place to another: between the inventory, equipment, abilities and
 * bags, or to and from a shop (selling and buying). A card dropped on gear sockets into it. Never changes `state`; returns the new
 * state, or a refusal (with an error message for the player when there is one).
 */
export function moveItem(
  state: InventoryState,
  { from, to }: MoveRequest,
  context: MoveContext,
): MoveResult {
  if (!from || !to) return rejected;
  const resolved = resolveMove(state, from, to, context);
  if ("moved" in resolved) return resolved;

  if (from.location !== "shop" && to.location !== "shop" && isSocketMove(resolved)) {
    const socketed = socketCard(state, resolved);
    if ("moved" in socketed) return socketed;
    const card = resolved.fromItem as InventoryItem;
    const gear = socketedGear(socketed, resolved.to.itemId) ?? (resolved.toItem as InventoryItem);
    return applied(socketed, { type: "socketed", card, gear });
  }
  if (to.location === "shop") {
    const sold = sellItem(state, resolved);
    if (!sold) return rejected;
    const gold = sold.gold - state.gold;
    const item = resolved.fromItem as InventoryItem;
    /* `sellItem` already refused anything but a whole number, missing meaning one */
    const amount = Number(resolved.from.amount) || 1;
    return applied(sold, { type: "sold", item, amount, gold });
  }
  if (from.location === "shop") {
    const bought = buyItem(state, resolved);
    if ("moved" in bought) return bought;
    const item = resolved.fromItem as InventoryItem;
    const amount = Number(item.amount) || 1;
    return applied(bought, { type: "bought", item, amount, gold: state.gold - bought.gold });
  }
  const transferred = transferItem(state, resolved);
  return transferred ? applied(transferred) : rejected;
}

/** The gear with this id after a card went in, wherever it sits. */
function socketedGear(state: InventoryState, id: string | undefined) {
  return (findEquipmentById(state.equipment, id).item ??
    findInventoryItemById(state.inventory, id) ??
    findBagItemById(state.inventory, id).item ??
    findAbilityById(state.abilities, id).item) as InventoryItem | null;
}
