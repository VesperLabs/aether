import { actors, isActorId, type ActorDefinition } from "@/content";
import { petLevel, type SavedPet } from "@/rules/capture";
import { npcStats } from "@/rules/stats";

/** A pet's HP and MP now, with their maximums. */
export interface PetVitals {
  hp: number;
  maxHp: number;
  mp: number;
  maxMp: number;
}

/** The actor a saved pet is a copy of. */
export const petActor = (pet: SavedPet) =>
  isActorId(pet.name) ? (actors[pet.name] as ActorDefinition) : undefined;

/** A pet's stats as it comes out at the level it has grown to, before any buffs. */
export function petStats(actor: ActorDefinition, pet: SavedPet) {
  const level = petLevel(pet, actor.baseStats.level);
  return npcStats({ ...actor, baseStats: { ...actor.baseStats, level } });
}

/**
 * A pet's HP and MP: live while it's out; stored, its saved share of the max HP it comes out with
 * (never below 1) and full MP, as it comes out.
 */
export function petVitals(pet: SavedPet, live?: PetVitals): PetVitals | undefined {
  if (live) return { hp: live.hp, maxHp: live.maxHp, mp: live.mp, maxMp: live.maxMp };
  const actor = petActor(pet);
  if (!actor) return undefined;
  const { maxHp, maxMp } = petStats(actor, pet);
  if (!maxHp) return undefined;
  return { hp: Math.max(1, Math.round(maxHp * (pet.hp ?? 1))), maxHp, mp: maxMp, maxMp };
}
