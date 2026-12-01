import { getCatalogItem, ORE_PER_INGOT, smeltPrice, smeltsInto } from "@/content";
import { addInventoryItem } from "./edit";
import { countByKey, takeByKey } from "./take-by-key";
import type { InventoryItem, InventoryState } from "./types";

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

/** How smelting the carried ore of `oreKey` goes, or undefined for anything that isn't ore. */
export function planSmelt(
  state: Pick<InventoryState, "inventory" | "abilities" | "gold">,
  oreKey: string,
): SmeltPlan | undefined {
  const ingotKey = smeltsInto(oreKey);
  if (!ingotKey) return undefined;
  const pricePerIngot = smeltPrice(oreKey);
  const possible = Math.floor(countByKey(state, oreKey) / ORE_PER_INGOT);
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
 * Smelts the carried ore of `oreKey` into ingots, `ORE_PER_INGOT` ore and a tier's gold each, as
 * many as the ore and the gold allow; an odd one left over stays. The ingots join a stack already
 * carried, else take a free slot. `build` makes the ingot stack. Never changes `state`.
 */
export function smeltOre(
  state: InventoryState,
  oreKey: string,
  build: (key: string, amount: number) => InventoryItem | null,
): SmeltResult {
  const plan = planSmelt(state, oreKey);
  if (!plan) return { smelted: false, error: "That can't be smelted." };
  const name = getCatalogItem(oreKey)?.name ?? oreKey;
  if (!plan.possible) return { smelted: false, error: `You need ${ORE_PER_INGOT} ${name}.` };
  if (!plan.ingots) return { smelted: false, error: `You need ${plan.pricePerIngot} gold.` };
  const spent = takeByKey(state, oreKey, plan.ore);
  const built = build(plan.ingotKey, plan.ingots);
  if (!spent || !built) return { smelted: false };
  /* Onto a loose stack of the same ingot when there is one */
  const stack = spent.inventory.find((slot) => slot?.key === plan.ingotKey && slot.id);
  const ingot = stack ? { ...built, id: stack.id } : built;
  return {
    smelted: true,
    ingot: built,
    cost: plan.cost,
    ore: plan.ore,
    state: {
      ...state,
      ...spent,
      gold: state.gold - plan.cost,
      inventory: addInventoryItem(spent.inventory, ingot),
    },
  };
}
