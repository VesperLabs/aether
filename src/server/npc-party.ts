import type { ActorBehaviors } from "@/content";
import type { Npc } from "./npc";
import { arrivedInRoom } from "./npc-opt-in";
import type { Player } from "./player";
import type { Actor } from "./net/actor";
import { joinPartyAsNpc, leavePartyAsNpc } from "./party-adapter";
import type { ServerWorld } from "./server-world";

/*
 * Adventurers that `party` join a player's party when invited, as another player would: a member
 * like any other, allied with the party, helping in its fights, its kills shared with it. It goes
 * along with whoever invited it, hunting and looting nearby but neither questing nor roaming off.
 * When it leaves the party (the party ends, or its player goes), it goes back to adventuring,
 * whole: nothing about it is lost.
 */

interface Membership {
  /** Its behaviors before it joined, given back when it leaves. */
  behaviors: ActorBehaviors | undefined;
  /** The player it goes along with: the one who invited it. */
  withId: string;
}

const members = new WeakMap<Npc, Membership>();

export const isPartyMember = (npc: Npc) => members.has(npc);

/** The player a party adventurer goes along with, while they're in the game. */
export function partyLeadOf(npc: Npc): Player | undefined {
  const membership = members.get(npc);
  return membership && npc.world.players[membership.withId];
}

/** The adventurers in the party `partyId`. */
export function partyAdventurers(world: ServerWorld, partyId: string | null | undefined) {
  if (!partyId) return [];
  return Object.values(world.npcs).filter((npc) => isPartyMember(npc) && npc.partyId === partyId);
}

/**
 * An adventurer `player` invited joins their party, its quests and travels put aside while it goes
 * along with them. False if it won't.
 */
export function joinParty(npc: Npc, player: Player, actor: Actor) {
  if (!npc.behaviors?.party || isPartyMember(npc) || npc.state.ownerId || npc.state.isDead) {
    return false;
  }
  if (npc.room?.name !== player.roomName) return false;
  if (!joinPartyAsNpc(npc.world, player.socketId, actor, npc)) return false;
  members.set(npc, { behaviors: npc.behaviors, withId: player.socketId });
  npc.behaviors = { ...npc.behaviors, quest: undefined, travel: undefined };
  npc.threat = {};
  npc.setLockedPlayerId(null);
  return true;
}

/** Leaves the party and goes back to adventuring, as it was. */
export function release(npc: Npc) {
  const membership = members.get(npc);
  if (!membership) return;
  members.delete(npc);
  leavePartyAsNpc(npc.world, npc);
  npc.behaviors = membership.behaviors;
  npc.threat = {};
  npc.setLockedPlayerId(null);
  arrivedInRoom(npc);
}
