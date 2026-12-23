import type { Player } from "@/client/views/player";
import type { Sign } from "@/client/views/sign";
import type { LyingSpellView } from "@/client/views/struck-spells";
import { BOMB_BOX, isBurningBomb } from "@/client/views/fuse-bomb";
import { areAlliesOnScreen } from "@/client/views/spell-stop";

/**
 * What can be targeted: a character, foe or ally (a pet, a party member, another player), or a
 * bomb burning on the ground (to shoot it away), or a sign to read.
 */
export type Target = Player | LyingSpellView | Sign;

/** Whether the target is a sign: read like a keeper is talked to, never fought, never a plate. */
const isSign = (target: Target) => (target as Sign).kind === "sign";

/**
 * The target picked with a click or tap (point and click), a plate, or Tab. A hostile one (a foe,
 * a bomb) takes attacks, shots and aimed spells instead of the cursor, and walking keeps facing
 * it; an ally is only marked. Moving keeps it; it goes when it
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

/** Whether the selection is a bomb: once its fuse is out it's gone, never taken for a character. */
let isSelectedBomb = false;

export function selectFoe(target: Target | undefined) {
  selected = target;
  isSelectedBomb = !!target && isBurningBomb(target);
}

const isGone = (target: Target) => {
  if (!target.active || !target.scene) return true;
  if (isSelectedBomb) return !isBurningBomb(target);
  return !!(target as Player).state?.isDead;
};

/** The selected target, while it's still there: alive, or a bomb still burning. */
export function getSelectedFoe() {
  if (selected && isGone(selected)) selected = undefined;
  return selected;
}

/** Whether the target is to be fought: a bomb, or a character not on the hero's side. */
export function isHostile(target: Target) {
  if (isBurningBomb(target)) return true;
  if (isSign(target)) return false;
  const scene = target.scene as
    | { hero?: Player; party?: { members?: { id?: string }[] } | null }
    | undefined;
  const hero = scene?.hero;
  if (!hero) return true;
  /* A keeper or anyone else to talk to is never fought, whatever side it's on */
  if ((target as Player).talks) return false;
  return !isAlly(target);
}

/** Whether the target is on the hero's side: in its party, a pet of a member, or its own side. */
export function isAlly(target: Target) {
  if (isBurningBomb(target) || isSign(target)) return false;
  const scene = target.scene as
    | { hero?: Player; party?: { members?: { id?: string }[] } | null }
    | undefined;
  const hero = scene?.hero;
  if (!hero) return false;
  const character = target as Player;
  /* The hero's party list is what the HUD shows: an adventurer in it (or a pet of a member) is
   * an ally even when its view doesn't carry the party's id */
  const members = new Set(scene.party?.members?.map((m) => m.id));
  const isInParty = [character.id, character.socketId, character.state?.ownerId].some(
    (id) => !!id && members.has(id),
  );
  return isInParty || areAlliesOnScreen(target.scene, hero, character);
}

/** The selected target if it's to be fought, for aiming and facing. */
export function getSelectedHostile() {
  const target = getSelectedFoe();
  return target && isHostile(target) ? target : undefined;
}

/** The selected target when it's a character, for its plate. */
export function getSelectedNpc() {
  const target = getSelectedFoe();
  return target && !isBurningBomb(target) && !isSign(target) ? (target as Player) : undefined;
}

/** The selected target as brackets frame it: a character by its hit box, a bomb by its ball. */
export function getSelectedFrame() {
  const target = getSelectedFoe();
  if (!target) return undefined;
  if (!isBurningBomb(target)) return target as Player | Sign;
  return { x: target.x, y: target.y, hitBox: BOMB_BOX };
}

/** The angle from `from` to the selected hostile target, in radians, or undefined with none. */
export function getSelectedFoeAngle(from: { x: number; y: number }) {
  const target = getSelectedHostile();
  if (!target) return undefined;
  /* A bomb is aimed at by its ball, above its foot */
  const y = isBurningBomb(target) ? target.y + BOMB_BOX.y : target.y;
  return Math.atan2(y - from.y, target.x - from.x);
}
