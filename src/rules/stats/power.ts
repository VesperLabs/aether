import { levelPower } from "@/content";

/**
 * Damage a character deals with bare hands at a level. A held weapon adds its damage on top, so
 * gear is worth about the same share of damage at every level.
 */
export function unarmedDamage(level: number): [number, number] {
  const power = levelPower(level);
  return [Math.round(power), Math.round(2 * power)];
}

/** How much defense an attacker of this level shrugs off: defense equal to it halves damage. */
export const DEFENSE_PER_POWER = 30;

/**
 * The share of physical damage that `defense` stops, from 0 up to (never reaching) 1. Diminishing
 * returns: each point counts for less, and a stronger attacker needs more defense to stop.
 */
export function defenseReduction(defense: number, attackerLevel: number): number {
  const d = Math.max(0, defense);
  return d / (d + DEFENSE_PER_POWER * levelPower(attackerLevel));
}

/**
 * Levels per step of a monster's power. Gear steps every 8 levels (`levelPower`), monsters every 5,
 * so a monster outgrows the gear you're wearing as you level: late in a tier you need the next
 * tier (or cards) to keep up, and a zone a few levels above you is a real threat until you do.
 */
const MONSTER_LEVELS_PER_POWER = 5;

/** How strong a monster is at its level: 1 at level 1, one more every `MONSTER_LEVELS_PER_POWER`. */
function monsterPower(level: number): number {
  return 1 + (Math.max(1, level) - 1) / MONSTER_LEVELS_PER_POWER;
}

/**
 * A monster's HP at its level, before its own `maxHp` override. Grows faster than its power, since
 * players' attributes and gear mods add damage on top of it.
 */
export function monsterHealth(level: number): number {
  return Math.round(18 * monsterPower(level) ** 1.47);
}

/** A monster's natural weapon (claws, teeth) at its level, before `NATURAL_WEAPON_SCALE`. */
export function naturalWeaponDamage(level: number): [number, number] {
  const power = monsterPower(level);
  return [Math.round(power), Math.round(2 * power)];
}
