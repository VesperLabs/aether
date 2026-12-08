import { entitiesInRoom } from "@/rules/world";
import { pruneThreat } from "@/rules/npc-behavior";
import type { ServerCharacter } from "./character";
import type { Npc } from "./npc";
import { cancelWindupAt } from "./npc-windup";

/**
 * Every NPC in the character's room drops its threat on them, lets go of them and calls off any
 * windup aimed at them.
 */
export function loseTrackOf(character: ServerCharacter) {
  if (!character.roomName) return;
  const id = character.characterId;
  const npcs = entitiesInRoom(character.world.npcs, character.roomName) as Npc[];
  for (const npc of npcs) {
    npc.threat = pruneThreat(npc.threat, (threatId) => threatId !== id);
    if (npc.state.lockedPlayerId === id) npc.setLockedPlayerId(null);
    if (!cancelWindupAt(npc, id)) continue;
    npc.callOffCast();
  }
}

/**
 * A character going through a door leaves its fights behind: nothing on this side keeps after
 * it, and an NPC forgets its own foes, so neither runs at a wall toward a door's far side in the
 * same map (the mine's inner doors).
 */
export function leaveFights(character: ServerCharacter) {
  loseTrackOf(character);
  if (character.kind !== "npc") return;
  const npc = character as Npc;
  npc.threat = {};
  npc.setLockedPlayerId(null);
}
