import type { Player } from "@/client/views/player";
import type { LyingSpellView } from "@/client/views/struck-spells";
import { BOMB_BOX, isBurningBomb } from "@/client/views/fuse-bomb";

/** What can be targeted: a foe, or a bomb burning on the ground (to shoot it away). */
export type Target = Player | LyingSpellView;

/**
 * The target picked with a click or tap (point and click), or Tab: attacks, shots and aimed spells
 * go at it instead of the cursor, and walking keeps facing it. Moving keeps it; it goes when it
 * dies, leaves or goes off, on Escape, on clicking it again, or when another is picked.
 */
let selected: Target | undefined;

/** The lock reaches the weapon's range, or at least this far, px: a melee reach is so short the
 * lock would flicker stepping in and out of a swing. */
const MIN_LOCK_RANGE = 120;

/** How near a target must be for walking to keep facing it, and for Tab to cycle to it, px. */
export function getLockRange(hero: Player) {
  const reach = Math.max(hero.getWeaponRange("handLeft"), hero.getWeaponRange("handRight"));
  return Math.max(MIN_LOCK_RANGE, reach);
}

export function selectFoe(target: Target | undefined) {
  selected = target;
}

const isGone = (target: Target) => {
  if (!target.active || !target.scene) return true;
  if (isBurningBomb(target)) return false;
  return !!(target as Player).state?.isDead;
};

/** The selected target, while it's still there: alive, or a bomb still burning. */
export function getSelectedFoe() {
  if (selected && isGone(selected)) selected = undefined;
  return selected;
}

/** The selected target when it's a character, for its plate. */
export function getSelectedNpc() {
  const target = getSelectedFoe();
  return target && !isBurningBomb(target) ? (target as Player) : undefined;
}

/** The selected target as brackets frame it: a character by its hit box, a bomb by its ball. */
export function getSelectedFrame() {
  const target = getSelectedFoe();
  if (!target) return undefined;
  if (!isBurningBomb(target)) return target as Player;
  return { x: target.x, y: target.y, hitBox: BOMB_BOX };
}

/** The angle from `from` to the selected target, in radians, or undefined with none. */
export function getSelectedFoeAngle(from: { x: number; y: number }) {
  const target = getSelectedFoe();
  if (!target) return undefined;
  /* A bomb is aimed at by its ball, above its foot */
  const y = isBurningBomb(target) ? target.y + BOMB_BOX.y : target.y;
  return Math.atan2(y - from.y, target.x - from.x);
}
