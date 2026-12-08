import { calculateNextMaxExp } from "@/rules/stats";
import type { SavedPet } from "./pet-slots";

/** A pet's level: what it has grown to, or its actor's own until it first gains exp. */
export const petLevel = (pet: Pick<SavedPet, "level">, actorLevel: number) =>
  pet.level ?? actorLevel;

/** A pet's exp into its level and what the level takes, for its bar. */
export function petExp(pet: Pick<SavedPet, "level" | "exp">, actorLevel: number) {
  return { exp: pet.exp ?? 0, maxExp: calculateNextMaxExp(petLevel(pet, actorLevel)) };
}

/**
 * The pet after gaining `amount` exp, levelling on the player's curve as often as it fills, with no
 * cap. A new entry; the old one is left as it was.
 */
export function gainPetExp<T extends SavedPet>(pet: T, actorLevel: number, amount: number): T {
  if (!(amount > 0)) return pet;
  let level = petLevel(pet, actorLevel);
  let exp = (pet.exp ?? 0) + amount;
  for (let next = calculateNextMaxExp(level); exp >= next; next = calculateNextMaxExp(level)) {
    exp -= next;
    level++;
  }
  return { ...pet, level, exp };
}
