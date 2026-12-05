import type { Npc } from "./npc";
import { arrivedInRoom, returnToSpawnRoom } from "./npc-opt-in";
import type { Player } from "./player";
import type { Actor } from "./net/actor";
export { isApartFromLead, isPartyMember, partyAdventurers, partyLeadOf } from "./npc-party-members";
import { joinPartyAsNpc, leavePartyAsNpc } from "./party-adapter";
import { mergeBehaviors } from "@/rules/npc-behavior";
import { members } from "./npc-party-members";

/*
 * Adventurers that `party` join a player's party when invited, as another player would: a member
 * like any other, allied with the party, helping in its fights, its kills shared with it. It goes
 * along with whoever invited it, hunting and looting nearby, never roaming off; it sees keepers only while that player stands still.
 * When it leaves the party (the party ends, or its player goes), it goes back to adventuring,
 * whole: nothing about it is lost.
 */

/** Adventurers let go by their party, until they are back where they spawned. */
const goingHome = new WeakSet<Npc>();

/**
 * One let go by its party, left in a room nobody is in, would stand there for good (free
 * adventurers only act where someone sees them), maybe in a zone far over its level. It is back
 * where it spawned at once: nobody sees it go. Where someone is, it walks on as usual.
 */
export function sendHomeIfUnwatched(npc: Npc) {
  if (!goingHome.has(npc)) return;
  goingHome.delete(npc);
  returnToSpawnRoom(npc);
}

/**
 * An adventurer `player` invited joins their party, its own route put aside while it goes along with
 * them: its quests wait for keepers near them. False if it won't.
 */
/**
 * Whether an adventurer would join a party now. From any room: once in, it heads after the player
 * through doors (`isApartFromLead`).
 */
export function canJoinParty(npc: Npc) {
  const { behaviors, state } = npc;
  return (
    !!behaviors?.party && !members.has(npc) && !state.ownerId && !state.isDead && !state.isAway
  );
}

function joinParty(npc: Npc, player: Player, actor: Actor) {
  if (!canJoinParty(npc)) return false;
  if (!joinPartyAsNpc(npc.world, player.socketId, actor, npc)) return false;
  goingHome.delete(npc);
  members.set(npc, { behaviors: npc.behaviors, withId: player.socketId });
  /*
   * Its travels keep only their door-walking: it follows its party through doors (`senseDoor`). It
   * picks no fights of its own: only foes that hit it, or that its party is fighting (`owned-npcs`).
   */
  npc.behaviors = mergeBehaviors(npc.behaviors, {
    travel: npc.behaviors?.travel || { route: "roam" },
    fight: { starts: "whenHit" },
  });
  npc.threat = {};
  npc.setLockedPlayerId(null);
  /* Forgets the prey and errands it sensed on its own */
  arrivedInRoom(npc);
  return true;
}

/** `player` invites an adventurer: it joins at once, as a player who accepted would, or says no. */
export function inviteAdventurer(npc: Npc, player: Player, actor: Actor) {
  if (!joinParty(npc, player, actor)) {
    actor.emit("message", { type: "error", message: "They won't join you." });
  }
}

/** Leaves the party and goes back to adventuring, as it was. */
export function release(npc: Npc) {
  const membership = members.get(npc);
  if (!membership) return;
  members.delete(npc);
  goingHome.add(npc);
  leavePartyAsNpc(npc.world, npc);
  npc.behaviors = membership.behaviors;
  npc.threat = {};
  npc.setLockedPlayerId(null);
  arrivedInRoom(npc);
}
