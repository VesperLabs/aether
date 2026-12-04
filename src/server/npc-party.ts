import type { ActorBehaviors } from "@/content";
import type { Npc } from "./npc";
import { arrivedInRoom } from "./npc-opt-in";
import type { Player } from "./player";
import type { Actor } from "./net/actor";
import { joinPartyAsNpc, leavePartyAsNpc } from "./party-adapter";

/*
 * Adventurers that `party` join a player's party when invited, as a player would: they go with
 * them as a companion (on their side, following, helping in their fights, their kills the party's),
 * still hunting and looting nearby but neither questing nor roaming off. When the party is gone
 * or the player leaves, they go back to adventuring, whole: nothing about them is lost.
 */

/** What each party member's behaviors were, to give back when it's let go. */
const before = new WeakMap<Npc, ActorBehaviors | undefined>();

export const isPartyMember = (npc: Npc) => before.has(npc);

/**
 * An adventurer `player` invited joins their party: it becomes their companion, on their side,
 * following them and fighting their fights, its quests and travels put aside. False if it won't.
 */
export function joinParty(npc: Npc, player: Player, actor: Actor) {
  if (!npc.behaviors?.party || npc.state.ownerId || npc.state.isDead) return false;
  if (npc.room?.name !== player.roomName) return false;
  if (!joinPartyAsNpc(npc.world, player.socketId, actor, npc)) return false;
  before.set(npc, npc.behaviors);
  npc.state.ownerId = player.socketId;
  npc.behaviors = { ...npc.behaviors, quest: undefined, travel: undefined };
  npc.threat = {};
  npc.setLockedPlayerId(null);
  return true;
}

/** Lets a party member go back to adventuring, as it was. */
export function release(npc: Npc) {
  if (!before.has(npc)) return;
  leavePartyAsNpc(npc.world, npc);
  npc.behaviors = before.get(npc);
  before.delete(npc);
  npc.state.ownerId = null;
  npc.threat = {};
  npc.setLockedPlayerId(null);
  arrivedInRoom(npc);
}
