import { POTION_BASES, consumeItemCommand, type ConsumeRequest } from "@/rules/inventory";
import type { AbilitySlot } from "@/rules/spells";
import type { ServerCharacter } from "../character";

/**
 * Uses up one potion or food, as a player's `consumeItem` does: potions share one cooldown and
 * restore hp and mp, food in a slot waits on that slot, and food gives its buffs. NPCs drink and
 * eat through this too. The result says whether anything was used.
 */
export function consume(character: ServerCharacter, request: ConsumeRequest) {
  const isReady = (item: { id?: string; base?: string }, location: string) => {
    if (POTION_BASES.includes(item.base as string)) return character.checkPotionCooldown().isReady;
    if (item.base === "food" && location === "abilities") {
      const slot = Object.keys(character.abilities ?? {}).find(
        (s) => character.abilities?.[s]?.id === item.id,
      );
      return !!slot && !!character.canCastSpell(slot as AbilitySlot);
    }
    return true;
  };
  const result = consumeItemCommand(character, request, isReady);
  if (!result.consumed) return result;
  if (result.isPotion) {
    character.state.lastPotion = character.world.now();
    if (result.hp) character.modifyStat("hp", result.hp);
    if (result.mp) character.modifyStat("mp", result.mp);
  }
  if (result.isFood) {
    for (const [name, level] of Object.entries(result.buffs)) {
      character.addBuff({ name, level, caster: character, shouldCalculateStats: false });
    }
  }
  character.calculateStats();
  return result;
}
