import { getCatalogItem, jewelFor, jewelPrice, type JewelKind } from "@/content";
import { addInventoryItem } from "./edit";
import { placeAt } from "./place-at";
import { countByKey, takeByKey } from "./take-by-key";
import type { InventoryItem, InventoryState, MoveEndpoint } from "./types";

/** What the jeweller asks for: a bar, a gem or none, and whether it becomes a ring or an amulet. */
export interface JewelOrder {
  kind: JewelKind;
  barKey: string;
  gemKey?: string | null;
}

/** What the jeweller can make of an order, and whether the player has what it takes. */
export interface JewelPlan {
  itemKey: string;
  cost: number;
  hasBar: boolean;
  hasGem: boolean;
  hasGold: boolean;
}

/** How an order goes, or undefined when the jeweller makes nothing of it. */
export function planJewel(
  state: Pick<InventoryState, "inventory" | "abilities" | "gold">,
  { kind, barKey, gemKey }: JewelOrder,
): JewelPlan | undefined {
  const itemKey = jewelFor(kind, barKey, gemKey);
  if (!itemKey) return undefined;
  const cost = jewelPrice(barKey);
  return {
    itemKey,
    cost,
    hasBar: countByKey(state, barKey) >= 1,
    hasGem: !gemKey || countByKey(state, gemKey) >= 1,
    hasGold: state.gold >= cost,
  };
}

export type JewelResult =
  | { made: true; state: InventoryState; item: InventoryItem; cost: number }
  | { made: false; error?: string };

/**
 * Makes a ring or amulet of one carried bar and gem (or none, for a plain one) for gold: the gem's
 * family at the bar's tier. It lands where it was dropped (`to`) if that slot is empty, else in the
 * first free slot. `build` makes the piece. Never changes `state`.
 */
export function craftJewel(
  state: InventoryState,
  order: JewelOrder,
  build: (key: string) => InventoryItem | null,
  to?: MoveEndpoint | null,
): JewelResult {
  const plan = planJewel(state, order);
  if (!plan) return { made: false, error: "The jeweller can't make that." };
  const name = (key: string) => getCatalogItem(key)?.name ?? key;
  if (!plan.hasBar) return { made: false, error: `You need a ${name(order.barKey)}.` };
  if (!plan.hasGem) return { made: false, error: `You need a ${name(order.gemKey ?? "")}.` };
  if (!plan.hasGold) return { made: false, error: `You need ${plan.cost} gold.` };

  let spent: Pick<InventoryState, "inventory" | "abilities"> | null = takeByKey(
    state,
    order.barKey,
    1,
  );
  if (spent && order.gemKey) spent = takeByKey({ ...state, ...spent }, order.gemKey, 1);
  const item = build(plan.itemKey);
  if (!spent || !item) return { made: false };
  const paid: InventoryState = { ...state, ...spent, gold: state.gold - plan.cost };
  const placed = placeAt(paid, to, item);
  return {
    made: true,
    item,
    cost: plan.cost,
    state: placed ?? { ...paid, inventory: addInventoryItem(paid.inventory, item) },
  };
}
