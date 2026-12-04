import { MAX_INVENTORY_ITEMS } from "@/rules/inventory";
import {
  acceptQuest,
  completeQuest,
  getPlayerQuestStatus,
  takeQuestItems,
  type PlayerQuestRecord,
  type QuestProgressInput,
} from "@/rules/quests";
import type { Quest } from "@/content";
import { withExpGain } from "@/rules/stats";

/** The parts of a live character (player or NPC) that quest turn-in reads and changes. */
interface QuestPlayer {
  quests: PlayerQuestRecord[];
  npcKills: Record<string, number>;
  inventory: QuestProgressInput["inventory"];
  abilities: QuestProgressInput["abilities"];
  gold: number;
  stats: { expGain?: number };
  addInventoryItem(item: Item): void;
  assignExp(amount: number): boolean;
}

/**
 * Legacy adapter for the pure `acceptQuest` rule: adds the quest to the player unless they
 * already have it.
 */
export function applyAcceptQuest(player: QuestPlayer, quest: Quest) {
  const record = acceptQuest(player, quest?.id);
  if (record) player.quests.push(record);
}

/**
 * Legacy adapter for the pure `completeQuest` rule: when the rule allows it, takes the quest
 * items, hands the player the reward items, awards exp and gold, and marks the quest completed.
 * On an error nothing is changed.
 */
export function applyCompleteQuest(
  player: QuestPlayer,
  quest: Quest | undefined,
  newId: () => string,
): { error?: string; didLevel?: boolean } {
  const result = completeQuest({
    status: getPlayerQuestStatus(player, quest),
    quest,
    inventory: player.inventory,
    abilities: player.abilities,
    maxInventoryItems: MAX_INVENTORY_ITEMS,
  });
  if (result.error) return { error: result.error };

  for (const { item, amount } of result.itemsToRemove) {
    const taken = takeQuestItems(player, item, amount);
    if (taken) {
      player.inventory = taken.inventory;
      player.abilities = taken.abilities;
    }
  }
  /* Rewards are built once per world, so each player gets their own copy with its own id.
     Stackables keep theirs, their key, so they join a stack the player already has. */
  for (const item of result.itemsToAdd) {
    const copy = structuredClone(item as Item);
    player.addInventoryItem(copy.type === "stackable" ? copy : { ...copy, id: newId() });
  }
  const didLevel = player.assignExp(withExpGain(result.exp ?? 0, player.stats.expGain));
  player.gold += result.gold;
  (player.quests.find((q) => q?.questId === quest?.id) as PlayerQuestRecord).isCompleted = true;
  return { didLevel };
}
