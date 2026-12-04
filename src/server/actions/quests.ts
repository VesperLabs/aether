import type { ServerCharacter } from "../character";

/**
 * Takes on a quest, for a player or an NPC: only one it doesn't have yet, done or not. Whether it
 * was taken.
 */
export function acceptQuest(character: ServerCharacter, questId: string) {
  const quest = character.world.quests?.[questId];
  if (!quest || character.getPlayerQuestStatus(quest)) return false;
  character.addQuest(quest);
  character.world.events.emit("characterInventoryChanged", { characterId: character.characterId });
  return true;
}

/**
 * Turns in a quest that's ready: its items are taken, its rewards (items, exp, gold) given. An
 * error when it isn't ready or there's no room for the rewards, and nothing changes.
 */
export function turnInQuest(character: ServerCharacter, questId: string) {
  const result = character.completeQuest(questId);
  if (result.error) return result;
  character.calculateStats();
  character.world.events.emit("characterInventoryChanged", { characterId: character.characterId });
  return result;
}
