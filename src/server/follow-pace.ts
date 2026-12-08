import type { FollowPace } from "@/rules/npc-behavior";
import type { Npc } from "./npc";
import { followedPlayerOf, isApartFromLead } from "./npc-party-members";

/** Past this far behind its player, it comes out of stealth to catch up. Closer, it creeps along. */
const FAR_BEHIND_PX = 160;

/**
 * How a party adventurer or a pet keeps pace with its player: it sneaks when they sneak, and only drops a
 * slowing buff (stealth) once it falls far behind or they are in another room, never for a few
 * steps.
 */
export function followPace(npc: Npc, leaderIdle: boolean): FollowPace {
  const lead = followedPlayerOf(npc);
  if (!lead) return {};
  const farBehind =
    isApartFromLead(npc, lead) || Math.hypot(lead.x - npc.x, lead.y - npc.y) > FAR_BEHIND_PX;
  return {
    isOnTheMove: !leaderIdle && farBehind,
    leadSneaking: lead.hasBuff("stealth"),
  };
}
