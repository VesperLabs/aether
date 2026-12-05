import type { SideInput } from "./rules";

/*
 * How a character, on the server or on screen, maps to the side it fights for. Both read the same
 * fields through here, so a spell can never stop on someone on screen that the server lets it pass.
 */

/** What a character carries that decides its side. */
export interface SidedCharacter {
  id: string;
  /** Players go by their socket id, which is what `ownerId` holds. */
  socketId?: string;
  kind: string;
  state?: { ownerId?: string | null } | null;
  /** An unowned NPC that fights for itself (see `isIndependentNpc`). */
  isIndependent?: boolean;
  partyId?: string | null;
}

/** An NPC that hunts (an adventurer) fights for itself, on the adventurers' side. */
export const isIndependentNpc = (npc: { behaviors?: { hunt?: unknown } | null }) =>
  !!npc.behaviors?.hunt;

/** Its side. An adventurer in a party stands for itself there, as a player does. */
export function toSide(c: SidedCharacter): SideInput {
  return {
    id: c.socketId || c.id,
    isPlayer: c.kind === "player" || !!c.partyId,
    ownerId: c.state?.ownerId,
    isIndependent: c.isIndependent,
  };
}
