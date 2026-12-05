import { isNpcHunter } from "./behavior-options";
import type { NpcBehaviorInput } from "./decide";

/*
 * How a hunter (an adventurer) fights unlike a mob: it doesn't stop mid-melee to cast.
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
  return isNpcHunter(npc) && !shoots && now - (state.lastSwingAt ?? -Infinity) < HUNTER_MELEE_MS;
}
