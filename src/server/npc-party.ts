import type { Npc } from "./npc";
import { arrivedInRoom } from "./npc-opt-in";
import type { Player } from "./player";
import type { Actor } from "./net/actor";
export { isApartFromLead, isPartyMember, partyAdventurers, partyLeadOf } from "./npc-party-members";
import { joinPartyAsNpc, leavePartyAsNpc } from "./party-adapter";
import { mergeBehaviors } from "@/rules/npc-behavior";
import { members } from "./npc-party-members";

/*
 * Adventurers that `party` join a player's party when invited, as another player would: a member
 * like any other, allied with the party, helping in its fights, its kills shared with it. It goes
 * along with whoever invited it, hunting and looting nearby but neither questing nor roaming off.
 * When it leaves the party (the party ends, or its player goes), it goes back to adventuring,
 * whole: nothing about it is lost.
 */

/**
 * An adventurer `player` invited joins their party, its quests and own route put aside while it goes
 * along with them. False if it won't.
 */
export function joinParty(npc: Npc, player: Player, actor: Actor) {
  if (!npc.behaviors?.party || members.has(npc) || npc.state.ownerId || npc.state.isDead) {
    return false;
  }
  if (npc.room?.name !== player.roomName) return false;
  if (!joinPartyAsNpc(npc.world, player.socketId, actor, npc)) return false;
  members.set(npc, { behaviors: npc.behaviors, withId: player.socketId });
  /*
   * Its travels keep only their door-walking: it follows its party through doors (`senseDoor`). It
   * picks no fights of its own: only foes that hit it, or that its party is fighting (`owned-npcs`).
   */
  npc.behaviors = mergeBehaviors(npc.behaviors, {
    quest: false,
    travel: npc.behaviors.travel || { route: "roam" },
    fight: { starts: "whenHit" },
  });
  npc.threat = {};
  npc.setLockedPlayerId(null);
  /* Forgets the prey and errands it sensed on its own */
  arrivedInRoom(npc);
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
