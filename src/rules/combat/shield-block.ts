/**
 * The warrior's shield block: a dodge that stands its ground. For a moment after raising the
 * shield, the next hit is caught on it and heals the blocker for what it would have dealt, plus
 * the buff's `blockHealBonus` percent of that on top.
 */

/** The buff the block spell puts on its caster; its duration is the block window. */
export const SHIELD_BLOCK_BUFF = "shieldBlock";

/** Hp a block heals: all of the `damage` it caught, plus `bonus` percent of it on top. */
export function getShieldBlockHeal(damage: number, bonus = 0) {
  return Math.round(Math.max(0, damage) * (1 + Math.max(0, bonus) / 100));
}
