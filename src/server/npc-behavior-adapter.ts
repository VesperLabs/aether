import { getSenses, homeAwayFromSpawn } from "./npc-opt-in";
import type { ServerCharacter } from "./character";
import { findCharacter } from "./find-character";
import { isPartyLeadIdle } from "./party-lead-idle";
import { partyLeadOf } from "./npc-party-members";
import type { Npc } from "./npc";
import { getRoomIndex } from "./room-index";
import { isAlly } from "./allegiance-adapter";
import { getBody } from "@/content";
import { hasClearWalk, hasLineOfSight, isOutOfMap } from "@/rules/movement";
import {
  AGGRO_KITE_RANGE,
  isNpcAggressive,
  isNpcSkittish,
  shootsOverWalls,
  type NpcBehaviorInput,
  type NpcNextSwing,
  type NpcPlayerView,
} from "@/rules/npc-behavior";

/**
 * The melee swing an NPC throws next, when its body has the swinging hand placed: the hand `doAttack` picks
 * (it alternates when both hold weapons), and what `planSwing` needs to sweep it.
 */
function getNextSwing(npc: Npc): NpcNextSwing | undefined {
  const race = npc.profile?.race;
  const count = npc.action === "attack_right" && npc.hasWeaponLeft() ? 2 : 1;
  const { action } = npc.getAttackActionName({ count });
  if (action !== "attack_right" && action !== "attack_left") return;
  const hand = action === "attack_left" ? "handLeft" : "handRight";
  if (!getBody(race)[hand]) return;
  const isMelee = hand === "handLeft" ? npc.hasMeleeWeaponLeft() : npc.hasMeleeWeaponRight();
  if (!isMelee) return;
  const held = npc.visibleEquipment?.[hand];
  return {
    race: race as string,
    action,
    reach: npc.getWeaponRange(hand),
    hasWeaponRange: !!held?.stats?.range,
    isUppercut: held?.base === "fist",
    bodyCenterY: npc.bodyCenterY,
    scale: npc.profile?.scale ?? 1,
  };
}

/** What the behavior rules need to know about a target, a player or an NPC. */
const toPlayerView = (target: ServerCharacter | undefined): NpcPlayerView | null =>
  target
    ? {
        socketId: target.socketId || target.id,
        x: target.x,
        y: target.y,
        bodySize: target.bodySize,
        isDead: target.state?.isDead,
        stats: target.stats,
        stealthBuff: target.getBuff("stealth"),
      }
    : null;

/**
 * The foe nearest an NPC that it would attack on sight. Wild NPCs go for players, owned NPCs and
 * adventurers (anyone off the wild side); owned NPCs never pick fights, they only answer them
 * (through threat).
 */
function nearestFoe(npc: Npc): ServerCharacter | undefined {
  if (npc.state.ownerId) return;
  const index = getRoomIndex(npc.world, npc.room.name);
  const distance = (c: ServerCharacter) => Math.hypot(c.x - npc.x, c.y - npc.y);
  let foe: ServerCharacter | undefined = index.players.nearest(npc);
  for (const other of index.npcs.near(npc, AGGRO_KITE_RANGE)) {
    /* Wild ones are its own side: skipped before the full allegiance check */
    if (!other.state.ownerId && !other.behaviors?.hunt && !other.partyId) continue;
    if (other === npc || isAlly(npc.world, npc, other)) continue;
    if (!foe || distance(other) < distance(foe)) foe = other;
  }
  return foe;
}

/** Copies what the NPC behavior rules read from a legacy `Npc` into plain data. */
export function buildNpcBehaviorInput(
  npc: Npc,
  frame: { time: number; delta: number; now: number },
): NpcBehaviorInput {
  const { state, world, room } = npc;
  const lockedPlayer = toPlayerView(findCharacter(world, state?.lockedPlayerId));
  const watches = isNpcAggressive(npc) || isNpcSkittish(npc) || lockedPlayer;
  const nearestPlayer = watches ? toPlayerView(nearestFoe(npc)) : null;
  /* Away from the room it spawned in, a traveller's leash is off: home is where it came in */
  const awayHome = homeAwayFromSpawn(npc);
  const leaderIdle = isPartyLeadIdle(npc);
  return {
    now: frame.now,
    time: frame.time,
    delta: frame.delta,
    npc: {
      x: npc.x,
      y: npc.y,
      vx: npc.vx,
      vy: npc.vy,
      bodySize: npc.bodySize,
      baseLevel: npc.baseStats?.level,
      stats: npc.stats,
      startingCoords: awayHome ?? npc.startingCoords,
      home: awayHome ?? npc.home(),
      /* The latest to start talking: the one it turns to */
      talker: findCharacter(world, npc.talkingIds?.at(-1)) ?? null,
      abilities: npc.abilities,
      buffs: npc.buffs,
      behaviors: npc.behaviors,
      weapons: {
        handLeft: npc.hasRangedWeaponLeft() ? { range: npc.getWeaponRange("handLeft") } : null,
        handRight: npc.hasRangedWeaponRight() ? { range: npc.getWeaponRange("handRight") } : null,
        meleeReach: npc.getWeaponRange(
          npc.hasMeleeWeaponRight() && !npc.hasMeleeWeaponLeft() ? "handRight" : "handLeft",
        ),
        swing: getNextSwing(npc),
      },
    },
    state,
    isStunned: npc.hasBuff("stun"),
    isWindupTargeted: !!npc.windup.targetId,
    lockedPlayer,
    nearestPlayer,
    threatTarget: toPlayerView(findCharacter(world, npc.threatTargetId())),
    leader: npc.findLeader(),
    leaderIdle,
    /* After a player on the move, or in another room: it keeps off buffs that slow it (stealth) */
    isOnTheMove: !!partyLeadOf(npc) && !leaderIdle,
    hasClearShot: shootsOverWalls(npc)
      ? undefined
      : (target) => hasLineOfSight(room.map.grid, npc, target),
    canTravel: (to) => {
      const map = npc.movementMap();
      return !isOutOfMap(map, to.x, to.y) && hasClearWalk(map.grid, npc, to, npc.bodySize);
    },
    senses: getSenses(npc),
    isNearCollideTile: npc.isNearCollideTile(),
    isOutOfBounds: npc.isOutOfBounds(),
  };
}
