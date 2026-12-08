import { LEADER_IDLE_MS } from "@/rules/npc-behavior";
import type { Npc } from "./npc";
import { followedPlayerOf, partyLeadOf } from "./npc-party-members";

/*
 * Whether the player a party adventurer goes with has stood still a while. Then it may mill about
 * near them and sell or shop at a keeper close by, and when they move again it falls back in.
 */

/** Moving less than this between checks, px, counts as standing still. */
const STILL_PX = 4;
/** While its player stands still, it runs errands only with keepers this near them, px. */
const PARTY_ERRAND_RANGE = 320;

/** Where its player last stood, and since when. */
const stands = new WeakMap<Npc, { x: number; y: number; since: number }>();

/** Whether the player this party adventurer (or pet) goes with has stood still for `LEADER_IDLE_MS`. */
export function isPartyLeadIdle(npc: Npc): boolean {
  const lead = followedPlayerOf(npc);
  if (!lead || lead.roomName !== npc.room?.name) return false;
  const now = npc.world.now();
  const stand = stands.get(npc);
  if (!stand || Math.hypot(lead.x - stand.x, lead.y - stand.y) > STILL_PX) {
    stands.set(npc, { x: lead.x, y: lead.y, since: now });
    return false;
  }
  return now - stand.since >= LEADER_IDLE_MS;
}

/**
 * Whether it may run an errand with `keeper`: always on its own; in a party only while its player
 * stands still, and only with a keeper near them.
 */
export function mayRunErrandWith(npc: Npc, keeper: { x: number; y: number }): boolean {
  const lead = partyLeadOf(npc);
  if (!lead) return true;
  if (!isPartyLeadIdle(npc)) return false;
  return Math.hypot(keeper.x - lead.x, keeper.y - lead.y) <= PARTY_ERRAND_RANGE;
}
