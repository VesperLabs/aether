import { ItemBuilder, getCatalogItem } from "@/content";
import { isInventoryFull, takeByKey } from "@/rules/inventory";
import {
  claimLevelReward,
  GOLD_REWARD_KEY,
  REROLL_ITEM_KEY,
  rollLevelReward,
  type LevelReward,
} from "@/rules/level-rewards";
import type { ServerWorld } from "./server-world";

/** The parts of a player a level reward reads and changes. */
interface RewardedPlayer {
  charClass?: string;
  inventory: (Item | null)[];
  abilities: Record<string, Item | null | undefined>;
  equipment: Record<string, Item | null | undefined>;
  levelRewards: LevelReward[];
  gold: number;
  addInventoryItem(item: Item): void;
}

type HeldItem = { key?: string; amount?: number; items?: (HeldItem | null)[] } | null | undefined;

/** Every item the player holds, bags' contents too, by key and amount. */
function heldItems(player: RewardedPlayer): { key: string; amount?: number }[] {
  const out: { key: string; amount?: number }[] = [];
  const add = (item: HeldItem) => {
    if (!item?.key) return;
    out.push({ key: item.key, amount: Number(item.amount) || 1 });
    item.items?.forEach(add);
  };
  [...player.inventory, ...Object.values(player.abilities), ...Object.values(player.equipment)]
    .map((item) => item as HeldItem)
    .forEach(add);
  return out;
}

/** Rolls a reward for every level from `from` (exclusive) up to `to`, onto the player's queue. */
export function grantLevelRewards(
  world: ServerWorld,
  player: RewardedPlayer,
  from: number,
  to: number,
) {
  for (let level = from + 1; level <= to; level++) {
    player.levelRewards.push(rollLevelReward(world.dice, rewardInput(player, level)));
  }
}

/** What a reward roll for `level` reads about the player. */
function rewardInput(player: RewardedPlayer, level: number) {
  const equipped = Object.values(player.equipment)
    .map((item) => item && getCatalogItem(item.key))
    .filter((item) => !!item)
    .map((item) => ({ type: item.type, level: item.level }));
  return { level, charClass: player.charClass, owned: heldItems(player), equipped };
}

/**
 * Spends one reroll dice to roll the reward for `level` again, in its place. An error when there
 * is no such reward or no dice; nothing changes then.
 */
export function rerollReward(
  world: ServerWorld,
  player: RewardedPlayer,
  level: number,
): { error?: string } {
  const index = player.levelRewards.findIndex((r) => r.level === level);
  if (index < 0) return { error: "That reward is gone." };
  const left = takeByKey(player, REROLL_ITEM_KEY, 1);
  if (!left) return { error: "You have no reroll dice." };
  player.inventory = left.inventory.map((item) => item ?? null);
  player.abilities = left.abilities;
  const rewards = [...player.levelRewards];
  rewards[index] = rollLevelReward(world.dice, rewardInput(player, level));
  player.levelRewards = rewards;
  return {};
}

/**
 * Gives the player choice `index` of their reward for `level` and drops that reward. An error
 * when there is no such reward or no room for it; nothing changes then.
 */
export function claimReward(
  world: ServerWorld,
  player: RewardedPlayer,
  level: number,
  index: number,
): { item?: Item; gold?: number; error?: string } {
  const claimed = claimLevelReward(player.levelRewards, level, index);
  if (!claimed) return { error: "That reward is gone." };
  const { key, slots, amount } = claimed.choice;
  /* Gold goes to the purse, never the bags: it always fits */
  if (key === GOLD_REWARD_KEY) {
    player.gold += amount ?? 0;
    player.levelRewards = claimed.rest;
    return { gold: amount };
  }
  const item = ItemBuilder.buildItem(world.dice, { key, slots }, amount ?? 1) as Item | null;
  if (!item) return { error: "That reward is gone." };
  if (isInventoryFull(player.inventory, item)) return { error: "Inventory is full." };
  player.addInventoryItem(item);
  player.levelRewards = claimed.rest;
  return { item };
}
