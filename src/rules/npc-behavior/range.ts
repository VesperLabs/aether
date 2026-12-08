import type { NpcNextSwing } from "./hand-reach";
import { NPC_SHOT_MARGIN, NPC_SHOULD_ATTACK_RANGE } from "./constants";

/** Anything with a position and, optionally, a body radius. */
export interface Body {
  x: number;
  y: number;
  bodySize?: number;
}

export function distanceBetween(first: Body | null | undefined, second: Body | null | undefined) {
  const dx = (second?.x as number) - (first?.x as number);
  const dy = (second?.y as number) - (first?.y as number);
  return Math.sqrt(dx * dx + dy * dy);
}

/** Edge-to-edge distance within `range`? (`undefined` when there is no target.) */
export function checkInRange(self: Body, target: Body | null | undefined, range: number) {
  if (!target) return;
  const thisRadius = self?.bodySize || 8;
  const targetRadius = target?.bodySize || 8;
  const distance = distanceBetween(self, target) - (thisRadius + targetRadius);
  return distance <= range;
}

/** The range of a ranged weapon in a hand, present only for hands holding one. */
export interface NpcWeaponRanges {
  handLeft?: { range: number } | null;
  handRight?: { range: number } | null;
  /** How far its melee swing reaches from its body centre, in pixels. */
  meleeReach?: number;
  /** Its next melee swing, when it has hands placed and a melee weapon in the swinging one. */
  swing?: NpcNextSwing;
}

/**
 * How close an NPC must be to attack: its ranged weapon's range, else how far its melee swing
 * reaches past its own feet, edge to edge (see `checkInRange`). The margin, so a target on the move
 * is still hit, is taken from that reach alone: a big body swings from as far inside it as a small.
 */
export function getShouldAttackRange(weapons: NpcWeaponRanges | null | undefined, bodySize = 8) {
  if (weapons?.handLeft) return weapons.handLeft.range;
  if (weapons?.handRight) return weapons.handRight.range;
  if (!weapons?.meleeReach) return NPC_SHOULD_ATTACK_RANGE;
  return Math.max(0, weapons.meleeReach - bodySize) * NPC_SHOT_MARGIN;
}
