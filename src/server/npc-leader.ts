import type { Point } from "@/rules/world";
import type { Npc } from "./npc";
import { isApartFromLead, partyLeadOf } from "./npc-party";

/*
 * Who an NPC follows, one rule for owned NPCs, party adventurers and summons: an owned NPC follows
 * its owner (`state.ownerId`), a party adventurer the player it goes with, and a summon the NPC that
 * called it in (`state.summonedBy`, see `npc-summons`).
 */

/** Who `npc` follows right now, if anyone. */
export function findLeader(npc: Npc): Point | null {
  if (npc.state.ownerId) return npc.owner() ?? null;
  /* An adventurer in a party goes along with whoever invited it, once in their room */
  const lead = partyLeadOf(npc);
  if (lead) return isApartFromLead(npc, lead) ? null : lead;
  return summonerOf(npc) ?? null;
}

/** Where it leashes to and walks back to: its owner, its summoner's home, else its own spawn. */
export function homeOf(npc: Npc): Point {
  const lead = npc.state.ownerId ? undefined : partyLeadOf(npc);
  /* Its party gone on through a door: it is on its way after them, not leashed back */
  if (lead && isApartFromLead(npc, lead)) return { x: npc.x, y: npc.y };
  const owner = npc.owner() ?? lead;
  if (owner) return { x: owner.x, y: owner.y };
  return summonerOf(npc)?.home() ?? npc.startingCoords;
}

/**
 * The living, wild NPC that summoned `npc` into its room, if any. One since caught or recruited
 * is no summoner any more: its brood goes.
 */
export function summonerOf(npc: Npc): Npc | undefined {
  const { summonedBy } = npc.state as { summonedBy?: string };
  const summoner = summonedBy ? npc.world.npcs[summonedBy] : undefined;
  if (!summoner || summoner.state.isDead || summoner.room?.name !== npc.room.name) return undefined;
  if (summoner.state.ownerId || partyLeadOf(summoner)) return undefined;
  return summoner;
}
