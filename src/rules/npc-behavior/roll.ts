import { DODGE_COOLDOWN } from "@/rules/movement";

/** How often an NPC that knows the dodge rolls out of an attack wound up at it. */
export const NPC_ROLL_CHANCE = 0.3;
/** How long before a windup ends it rolls, ms: the hit lands early in its invulnerable moment. */
export const NPC_ROLL_LEAD_MS = 30;

export interface RollPlanInput {
  /** How long the attack aimed at it winds up, ms. */
  windupMs: number;
  now: number;
  /** When its last roll started, ms. */
  lastDodge?: number;
  /** A roll of the dice in [0, 1). */
  roll: number;
}

/**
 * Whether an NPC rolls out of an attack it sees winding up at it, every once in a while and only
 * when its dodge will be off cooldown by then: the ms from now to roll in, else undefined.
 */
export function planNpcRoll({ windupMs, now, lastDodge, roll }: RollPlanInput) {
  if (roll >= NPC_ROLL_CHANCE) return undefined;
  const delay = Math.max(0, windupMs - NPC_ROLL_LEAD_MS);
  if (now + delay - (lastDodge ?? -Infinity) < DODGE_COOLDOWN) return undefined;
  return delay;
}
