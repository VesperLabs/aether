import { areAllies } from "@/rules/allegiance";
import { isPartyMember } from "@/rules/party";
import type { ServerWorld } from "./server-world";
import { findCharacter } from "./find-character";

/** What the server knows about a character's side. */
interface Sided {
  id: string;
  socketId?: string;
  kind: string;
  state?: { ownerId?: string | null } | null;
  behaviors?: { hunt?: unknown };
  partyId?: string | null;
}

/**
 * Are two live characters on the same side? Members of one party are (players and adventurers in
 * it), and so are the NPCs they own.
 */
export function isAlly(world: ServerWorld, a: Sided, b: Sided): boolean {
  return areAllies(toSide(a), toSide(b), (memberA, memberB) =>
    isPartyMember(world.partyState, findCharacter(world, memberA)?.partyId, memberB),
  );
}

/*
 * Players are filed under their socket id, which is what `ownerId` holds. An adventurer in a party
 * stands for itself there, as a player does.
 */
const toSide = (c: Sided) => ({
  id: c.socketId || c.id,
  isPlayer: c.kind === "player" || !!c.partyId,
  ownerId: c.state?.ownerId,
  isIndependent: !!c.behaviors?.hunt,
});
