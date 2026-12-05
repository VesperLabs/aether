/*
 * Who fights whom. Every character is on a side: a player on their own, an owned NPC (pet or follower) on its owner's,
 * an independent NPC (one that hunts, an adventurer) on the adventurers' side, and every other NPC on the wild side. Hits, heals and targets all ask `areAllies`, so no feature
 * checks "is this a player" or "is this a pet" itself.
 */

/** The side every unowned NPC is on. */
const WILD_SIDE = "wild";
/** The side hunting NPCs share: they never hunt or hurt each other. */
const ADVENTURER_SIDE = "adventurers";

/** What allegiance reads from a character. */
export interface SideInput {
  id: string;
  isPlayer: boolean;
  /** The player that owns this NPC, if a player owns it. */
  ownerId?: string | null;
  /** An unowned NPC that fights for itself, as a player does (it `hunt`s). */
  isIndependent?: boolean;
}

/** The side a character fights for: its own id for a player, its owner's for an owned NPC, else wild. */
export function sideOf(character: SideInput): string {
  if (character.isPlayer) return character.id;
  if (character.ownerId) return character.ownerId;
  return character.isIndependent ? ADVENTURER_SIDE : WILD_SIDE;
}

/**
 * Are `a` and `b` on the same side? Two players' sides are allied when they share a party, which
 * `isPartyMember(playerA, playerB)` answers; owned NPCs share their owner's party.
 */
export function areAllies(
  a: SideInput,
  b: SideInput,
  isPartyMember: (playerA: string, playerB: string) => boolean = () => false,
): boolean {
  const sideA = sideOf(a);
  const sideB = sideOf(b);
  if (sideA === sideB) return true;
  if ([sideA, sideB].some((side) => side === WILD_SIDE || side === ADVENTURER_SIDE)) return false;
  return isPartyMember(sideA, sideB);
}
