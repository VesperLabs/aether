import { getCooldown, getNextAttackCount, getSwingDelay, type Cooldown } from "./attack";
import { hasRangedWeapon, isDualWielding, type WeaponHolder } from "./weapons";

/**
 * Longest a melee swing holds its pose; the weapon's cooldown (its attack delay) runs on past it.
 * A double strike's second swipe starts as the first one's pose ends.
 */
export const SWING_MS = 300;

export type SwingCount = 1 | 2;

export interface SwingClock {
  /** When the last swing of either hand started. */
  lastAttack: number;
  /** Which hand that was: 1 the main hand, 2 a dual-wielder's left. */
  lastAttackCount?: number;
}

export interface SwingStats {
  attackDelay: number;
  offHandAttackDelay?: number;
}

/** How long swing `count` holds its pose: a bow's draw lasts its whole delay, a blade's `SWING_MS` at most. */
export function getSwingPoseMs(stats: SwingStats, count: number | undefined, isRanged: boolean) {
  const delay = getSwingDelay(stats, count);
  return isRanged ? delay : Math.min(delay, SWING_MS);
}

/** Whether the last swing is still holding its pose at `now`. */
export function isSwinging(clock: SwingClock, stats: SwingStats, isRanged: boolean, now: number) {
  return now < clock.lastAttack + getSwingPoseMs(stats, clock.lastAttackCount, isRanged);
}

/** Which hand swings next: dual-wielders and bare fists take turns, everyone else the main hand. */
export function getNextSwing(clock: SwingClock, character: WeaponHolder): SwingCount {
  return getNextAttackCount(clock.lastAttackCount, character) === 2 ? 2 : 1;
}

/** The cooldown before the next swing may start, as of `now`: the last swing's whole delay. */
export function getSwingCooldown(clock: SwingClock, stats: SwingStats, now: number): Cooldown {
  return getCooldown(getSwingDelay(stats, clock.lastAttackCount), clock.lastAttack, now);
}

/** The clock after swing `count` starts at `now`. */
export function recordSwing(count: SwingCount, now: number): SwingClock {
  return { lastAttack: now, lastAttackCount: count };
}

/** Whether a release at `charge` swipes both blades: a dual-wielder's full charge. */
export function isDoubleStrike(charge: number, character: WeaponHolder) {
  return charge >= 1 && isDualWielding(character) && !hasRangedWeapon(character);
}

/** The other hand's swing. */
export function otherHand(count: number): SwingCount {
  return count === 2 ? 1 : 2;
}
