import { getRoomMateState, type FullCharacterWire } from "@/network";
import type { System } from "@/rules/world";
import { findCharacter } from "./find-character";
import type { ServerWorld } from "./server-world";

/** How often members hear about the ones in other rooms. Room mates already come every tick. */
const AWAY_SYNC_MS = 1000;

/** When each world last sent, so test servers never share a clock. */
const lastSentAt = new WeakMap<ServerWorld, number>();

/**
 * Sends each party member the state of the members in other rooms (`partyMembers`), whom their
 * room's sync never shows. Only parties that are split up cost anything, and only once a second.
 */
export const syncAwayPartyMembers: System<ServerWorld> = (world, { now }) => {
  if (now - (lastSentAt.get(world) ?? -Infinity) < AWAY_SYNC_MS) return;
  lastSentAt.set(world, now);
  for (const party of world.partyState.parties) {
    const members = party.members.flatMap((member) => {
      const character = findCharacter(world, member.id);
      return character ? [{ character, roomName: character.roomName }] : [];
    });
    if (new Set(members.map((m) => m.roomName)).size < 2) continue;
    const states = new Map<string, FullCharacterWire>();
    const stateOf = (id: string, character: (typeof members)[number]["character"]) => {
      if (!states.has(id)) states.set(id, getRoomMateState(character));
      return states.get(id) as FullCharacterWire;
    };
    for (const { character, roomName } of members) {
      const socket = world.players[character.id] && world.io.to(character.id);
      if (!socket) continue;
      const away = members
        .filter((m) => m.roomName !== roomName)
        .map((m) => stateOf(m.character.id, m.character));
      socket.emit("partyMembers", away);
    }
  }
};
