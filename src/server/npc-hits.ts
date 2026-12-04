import type { AbilityDetails, AbilitySlot } from "@/rules/spells";
import { canHitPlayer } from "@/rules/spells";
import { mobKilledEvents, type Hand } from "@/rules/combat";
import { entitiesInRoom } from "@/rules/world";
import { getHitGraceMs } from "@/rules/movement";
import { isAlly } from "./allegiance-adapter";
import type { ServerCharacter } from "./character";
import type { Npc } from "./npc";
import { sendHits, type ShotContact } from "./shot-impact";
import { growFromKills } from "./npc-opt-in";
import { partyLeadOf } from "./npc-party";

/** What an NPC's hit lands with: the ability and hand behind it, and the shot that carried it. */
interface Landing {
  abilitySlot?: AbilitySlot;
  hand?: Hand;
  ability?: AbilityDetails;
  shot?: ShotContact;
}

/**
 * Damages (or, for holy, heals) everyone an NPC's attack or spell hit: foes need "enemy", its own side
 * "ally", itself "self". An owned NPC's kills count as its owner's: exp, loot and quest progress.
 */
export function applyNpcHits(npc: Npc, ids: string[], landing: Landing) {
  const { world, room } = npc;
  const roomName = room.name;
  const { abilitySlot, hand, ability } = landing;
  const allowedTargets = (ability ?? npc.getAbilityDetails(abilitySlot)).spell.targets;
  const victims = [
    ...entitiesInRoom(world.players, roomName),
    ...entitiesInRoom(world.npcs, roomName),
  ] as ServerCharacter[];

  const hitList: Hit[] = [];
  const kills: Npc[] = [];
  const landedAt = world.now();
  for (const victim of victims) {
    if (!ids.includes(victim.id)) continue;
    const isSelf = victim.id === npc.id;
    const isPartyMember = !isSelf && isAlly(world, npc, victim);
    if (!canHitPlayer({ allowedTargets, isSelf, isPartyMember })) continue;
    /* A player's dodge may still be on its way: their hit waits for it (see `landOnPlayer`) */
    const grace = victim.kind === "player" ? getHitGraceMs(victim.viewLagMs) : 0;
    if (grace > 0) {
      npc.timers.after(grace, () => landOnPlayer(npc, victim, landedAt, landing));
      continue;
    }
    const newHits = npc.calculateDamage(victim, abilitySlot, hand, ability);
    if (victim.kind === "npc" && newHits.some((hit) => hit.type === "death")) {
      kills.push(victim as Npc);
    }
    hitList.push(...newHits);
  }

  const owner = npc.owner();
  /* An owned NPC's kills are its owner's; a party adventurer's are shared with its party */
  const creditTo = owner ?? partyLeadOf(npc);
  if (creditTo && kills.length > 0) creditTo.creditKills(kills, hitList);
  /* A kill of its own (an adventurer's) drops loot as a player's does; its exp comes from growing */
  else if (kills.length > 0) creditOwnKills(npc, kills);
  growFromKills(npc, hitList);

  sendHits(world, roomName, hitList, landing.shot);
}

/**
 * An NPC's hit on a player, held back by the player's lag so a dodge they made in time on their
 * screen (backdated by the same lag when it arrived) still counts. Rolling as it landed, by their
 * view, it misses; a roll begun later is too late. It lands now, unless they've left or died.
 */
function landOnPlayer(
  npc: Npc,
  victim: ServerCharacter,
  landedAt: number,
  { abilitySlot, hand, ability, shot }: Landing,
) {
  const roomName = npc.room?.name;
  if (!roomName || victim.roomName !== roomName || victim.state.isDead) return;
  /* Judged as it landed: a roll begun after that, by their view, is too late */
  const hits = npc.calculateDamage(victim, abilitySlot, hand, ability, landedAt);
  growFromKills(npc, hits);
  sendHits(npc.world, roomName, hits, shot);
}

/** Tells the world an unowned NPC killed these mobs, so they drop loot. Nobody else shares it. */
function creditOwnKills(npc: Npc, kills: Npc[]) {
  const killer = { id: npc.id, level: npc.stats.level, magicFind: npc.stats.magicFind ?? 0 };
  for (const kill of mobKilledEvents(killer, [npc.id], npc.room.name, kills)) {
    npc.world.events.emit("mobKilled", kill);
  }
}
