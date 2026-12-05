import { areAllies, isIndependentNpc, toSide, type SidedCharacter } from "@/rules/allegiance";
import { isPartyMember } from "@/rules/party";
import type { ServerWorld } from "./server-world";
import { findCharacter } from "./find-character";

/** What the server knows about a character's side: an NPC's from its `behaviors`. */
type ServerSided = Omit<SidedCharacter, "isIndependent"> & { behaviors?: { hunt?: unknown } };

/**
 * Are two live characters on the same side? Members of one party are (players and adventurers in
 * it), and so are the NPCs they own.
 */
export function isAlly(world: ServerWorld, a: ServerSided, b: ServerSided): boolean {
  const side = (c: ServerSided) => toSide({ ...c, isIndependent: isIndependentNpc(c) });
  return areAllies(side(a), side(b), (memberA, memberB) =>
    isPartyMember(world.partyState, findCharacter(world, memberA)?.partyId, memberB),
  );
}
