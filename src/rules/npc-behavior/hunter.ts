import { isNpcHunter, getNpcCharge } from "./behavior-options";
import type { NpcBehaviorInput } from "./decide";
import { planSwingHold } from "./intents";

/*
 * How a hunter (an adventurer) fights unlike a mob: it keeps after its prey, charging on the move,
 * and doesn't stop mid-melee to cast.
 */

/** How long after its last swing a hunter counts as mid-melee. */
const HUNTER_MELEE_MS = 5000;

/**
 * A melee hunter that has swung in the last few seconds is mid-melee: a timed spell would root it
 * on the spot, so it keeps to its weapon. It opens a fight with one, or casts when its prey breaks
 * off. One that shoots (a wand, a bow) stands to fire anyway, so its spells are never held back.
 */
export function isTradingBlows(
  npc: NpcBehaviorInput["npc"],
  state: NpcBehaviorInput["state"],
  now: number,
) {
  const shoots = !!(npc.weapons?.handLeft || npc.weapons?.handRight);
  return isNpcHunter(npc) && !shoots && now - (state.lastAttack ?? -Infinity) < HUNTER_MELEE_MS;
}

/**
 * How far short of its reach a hunter starts winding up a swing: about half the ground it covers
 * while it charges, so it charges on the move and dives in as it lets go, rather than walking up,
 * stopping and standing through the wind-up. Others wait until they're in reach.
 */
export function swingApproach(npc: NpcBehaviorInput["npc"], chargeStep: number | undefined) {
  if (!isNpcHunter(npc)) return 0;
  const { windupMs } = planSwingHold(npc, getNpcCharge(npc, chargeStep));
  return ((npc.stats?.walkSpeed ?? 0) * windupMs) / 2000;
}
