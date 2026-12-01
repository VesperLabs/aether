/** Gold from kills: how often a mob drops a pile, and how much is in it. */

/** The item `type` of a gold pile. Grabbing one pays its `amount` into the purse. */
export const GOLD_TYPE = "gold";

/** Chance that a fighting mob drops a gold pile. */
const GOLD_CHANCE = 0.6;
/** Gold per mob level, before the roll. */
const GOLD_PER_LEVEL = 1.5;
/** The roll spreads the amount this far either side of the average. */
const GOLD_SPREAD = 0.5;

export interface GoldDropInput {
  mobLevel: number;
  /** Harmless critters, pets and keepers drop no gold. */
  dropsGold: boolean;
}

/** How much gold a kill drops, or 0 for none. Small: selling loot stays the main income. */
export function rollGoldDrop(input: GoldDropInput, rng: () => number): number {
  if (!input.dropsGold) return 0;
  if (rng() >= GOLD_CHANCE) return 0;
  const average = 1 + Math.max(1, input.mobLevel) * GOLD_PER_LEVEL;
  const roll = 1 - GOLD_SPREAD + rng() * GOLD_SPREAD * 2;
  return Math.max(1, Math.round(average * roll));
}

/** The loot item for a gold pile of `amount`. */
export function goldItem(amount: number) {
  return { id: GOLD_TYPE, key: GOLD_TYPE, type: GOLD_TYPE, name: "Gold", amount };
}

/** How much of `asked` a player can drop from a purse of `have`: whole gold, at most all of it; 0 for none. */
export function goldToDrop(have: number, asked: unknown): number {
  const amount = Math.floor(Number(asked));
  if (!Number.isFinite(amount) || amount < 1) return 0;
  return Math.min(amount, Math.max(0, Math.floor(have || 0)));
}

/** Whether a loot item is a gold pile. */
export function isGold(item: { type?: string } | null | undefined): boolean {
  return item?.type === GOLD_TYPE;
}
