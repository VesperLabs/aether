import type { ActorBehaviors } from "@/content";
import type { Npc } from "./npc";
import type { Player } from "./player";
import type { ServerWorld } from "./server-world";
import { getParty } from "@/rules/party";

/* Which adventurers are in a party, and with whom (see `npc-party.ts`). */

interface Membership {
  /** Its behaviors before it joined, given back when it leaves. */
  behaviors: ActorBehaviors | undefined;
}

/** A Map, not a WeakMap, so the few there are can be walked (`isRoomKeptByParty`). */
export const members = new Map<Npc, Membership>();

export const isPartyMember = (npc: Npc) => members.has(npc);

/**
 * The player a party adventurer goes along with: its party's leader. If an adventurer leads (the
 * leader left and it was next), the first player still in it. None once only adventurers are
 * left: no party is adventurers alone, so they all go back to adventuring (`keepOwnedNear`).
 */
export function partyLeadOf(npc: Npc): Player | undefined {
  const party = members.has(npc) ? getParty(npc.world.partyState, npc.partyId) : undefined;
  if (!party) return undefined;
  const ordered = [...party.members].sort((a, b) => Number(b.isLeader) - Number(a.isLeader));
  for (const { id } of ordered) {
    const player = npc.world.players[id];
    if (player?.partyId === party.id) return player;
  }
  return undefined;
}

/**
 * The player an NPC keeps pace with: a pet or follower's owner, a party adventurer's lead. It
 * sneaks when they sneak and mills about when they stand still.
 */
export function followedPlayerOf(npc: Npc): Player | undefined {
  return npc.owner() ?? partyLeadOf(npc);
}

/**
 * Whether a party adventurer is cut off from the player it goes with: they are in another room, or
 * in this one but somewhere it can't walk to (through a door inside the map, as in the mine). Then
 * it heads after them through doors (`senseDoor`) rather than follow.
 */
export function isApartFromLead(npc: Npc, lead: Player): boolean {
  return lead.roomName !== npc.room?.name || !npc.canReach(lead);
}

/** The adventurers in the party `partyId`. */
export function partyAdventurers(world: ServerWorld, partyId: string | null | undefined) {
  if (!partyId) return [];
  return Object.values(world.npcs).filter((npc) => isPartyMember(npc) && npc.partyId === partyId);
}

/**
 * Whether a party adventurer is in `roomName`: it keeps its room going as the player it stands in
 * for would (see `isRoomWatched`). A dead one too, or nothing would tick its respawn once its
 * party left.
 */
export function isRoomKeptByParty(world: ServerWorld, roomName: string) {
  for (const npc of members.keys()) {
    if (world.npcs[npc.id] !== npc) members.delete(npc);
    else if (npc.room?.name === roomName) return true;
  }
  return false;
}
