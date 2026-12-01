import { getCatalogItem, ORE_PER_INGOT, smeltPrice, smeltsInto } from "@/content";
import { addInventoryItem } from "./edit";
import { findBagItemBySlot } from "./lookup";
import { placeAt } from "./place-at";
import { countByKey, takeByKey } from "./take-by-key";
import type { InventoryItem, InventoryState, MoveEndpoint } from "./types";

/** What the smith can make of the ore of this key the player carries, and what it costs. */
export interface SmeltPlan {
  ingotKey: string;
  /** Ingots it makes: as many as the ore and the gold allow, or 0. */
  ingots: number;
  /** Ingots the ore alone would make, gold aside. */
  possible: number;
  ore: number;
  cost: number;
  pricePerIngot: number;
}

/**
 * How smelting the carried ore of `oreKey` goes, at most `limit` of it when set, or undefined for
 * anything that isn't ore.
 */
export function planSmelt(
  state: Pick<InventoryState, "inventory" | "abilities" | "gold">,
  oreKey: string,
  limit = Infinity,
): SmeltPlan | undefined {
  const ingotKey = smeltsInto(oreKey);
  if (!ingotKey) return undefined;
  const pricePerIngot = smeltPrice(oreKey);
  const possible = Math.floor(Math.min(countByKey(state, oreKey), limit) / ORE_PER_INGOT);
  const ingots = Math.min(possible, Math.floor(state.gold / pricePerIngot));
  return {
    ingotKey,
    ingots,
    possible,
    ore: ingots * ORE_PER_INGOT,
    cost: ingots * pricePerIngot,
    pricePerIngot,
  };
}

export type SmeltResult =
  | { smelted: true; state: InventoryState; ingot: InventoryItem; cost: number; ore: number }
  | { smelted: false; error?: string };

/**
 * Smelts the carried ore of `oreKey`, at most `limit` of it, into ingots, `ORE_PER_INGOT` ore and
 * a tier's gold each, as many as the ore and the gold allow; an odd one left over stays. The ingots
 * land where they were dropped (`to`): an empty slot, or a stack of the same ingot there. Else
 * they join a stack already carried, else take a free slot. `build` makes the ingot stack. Never changes `state`.
 */
export function smeltOre(
  state: InventoryState,
  oreKey: string,
  build: (key: string, amount: number) => InventoryItem | null,
  limit = Infinity,
  to?: MoveEndpoint | null,
): SmeltResult {
  const plan = planSmelt(state, oreKey, limit);
  if (!plan) return { smelted: false, error: "That can't be smelted." };
  const name = getCatalogItem(oreKey)?.name ?? oreKey;
  if (!plan.possible) return { smelted: false, error: `You need ${ORE_PER_INGOT} ${name}.` };
  if (!plan.ingots) return { smelted: false, error: `You need ${plan.pricePerIngot} gold.` };
  const spent = takeByKey(state, oreKey, plan.ore);
  const built = build(plan.ingotKey, plan.ingots);
  if (!spent || !built) return { smelted: false };
  const paid: InventoryState = { ...state, ...spent, gold: state.gold - plan.cost };
  /* Onto the stack it was dropped on, else a loose stack of the same ingot, when there is one */
  const target = slotAt(paid, to);
  const stack =
    target?.key === plan.ingotKey
      ? target
      : paid.inventory.find((slot) => slot?.key === plan.ingotKey && slot.id);
  const placed = stack ? null : placeAt(paid, to, built);
  const ingot = stack ? { ...built, id: stack.id } : built;
  return {
    smelted: true,
    ingot: built,
    cost: plan.cost,
    ore: plan.ore,
    state: placed ?? { ...paid, inventory: addInventoryItem(paid.inventory, ingot) },
  };
}

/** The item in the inventory or bag slot `to` names, if any. */
function slotAt(state: InventoryState, to: MoveEndpoint | null | undefined) {
  const index = Number(to?.slot);
  if (to?.location === "inventory") return state.inventory[index] ?? undefined;
  if (to?.location === "bag") return findBagItemBySlot(state.inventory, to.bagId, index);
  return undefined;
}
