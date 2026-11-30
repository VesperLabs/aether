import { wanderRadius } from "./behavior-options";
import { NPC_LEASH_RANGE } from "./constants";
import { distanceBetween, type Body } from "./range";
import type { NpcBehaviorInput } from "./decide";

/**
 * Pulled too far past where it roams: `NPC_LEASH_RANGE` beyond its `wander` radius around home.
 * From the edge of its patch, so a hit wherever it wandered to is fought, never walked away from.
 */
export function isPastLeash(npc: NpcBehaviorInput["npc"], home: Body) {
  return distanceBetween(npc, home) > (wanderRadius(npc) ?? 0) + NPC_LEASH_RANGE;
}
