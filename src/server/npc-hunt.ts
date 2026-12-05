import { DEFAULT_HUNT_CROWD, DEFAULT_HUNT_RANGE, DEFAULT_HUNT_REST } from "@/content";
import {
  behaviorOptions,
  calculateNpcAggroRange,
  findLureSpot,
  isNpcAggressive,
  lureReach,
  type NpcSenses,
  type PackMob,
  type PullSense,
} from "@/rules/npc-behavior";
import type { Npc } from "./npc";
import { isAlly } from "./allegiance-adapter";
import { getRoomIndex } from "./room-index";

/*
 * The `hunt` behavior's server side: which mob a hunter goes after, and what it senses of its
 * prey's pack to draw it out of it (the `pull` behavior).
 */

/**
 * With nobody to fight yet: takes on the nearest mob in range that fights, by holding a grudge
 * against it, the way a companion joins its owner's fight. The fight behavior does the rest.
 */
export function huntNearest(npc: Npc, senses: NpcSenses, wanted: readonly string[]) {
  const options = behaviorOptions(npc, "hunt");
  if (!options || npc.threatTargetId()) return;
  /* Its fight is over: it may get away again in the next one (others reset on walking home) */
  npc.state.retreatAt = undefined;
  senses.recovering = isRecovering(npc, options, senses.recovering);
  /* Heals up, picks up what the last fight dropped and sees the quest keeper in its room, before
   * looking for the next */
  if (senses.recovering || senses.loot || senses.quest) return;
  const range = options.range ?? DEFAULT_HUNT_RANGE;
  /* Its quest's mobs first, when any are in reach; else whatever fights */
  let prey: Npc | undefined;
  let nearest = range;
  let preyIsWanted = false;
  let preyNeedsPull = false;
  for (const other of Object.values(npc.world.npcs)) {
    if (other === npc || other.room?.name !== npc.room.name || other.state.isDead) continue;
    /* Mobs that fight: not keepers, critters that never fight, anyone on its side, or a player's
     * companion, which would drag its owner into the fight */
    if (other.talks || !behaviorOptions(other, "fight") || isAlly(npc.world, npc, other)) continue;
    if (other.state.ownerId) continue;
    const distance = Math.hypot(other.x - npc.x, other.y - npc.y);
    if (distance > range) continue;
    /* Nothing behind walls it has no way round, nor far above its level unless its quest asks */
    const isWanted = wanted.includes(other.name);
    if (!isWanted && other.stats.level > npc.stats.level + HUNT_LEVEL_REACH) continue;
    if (!npc.canReach(other)) continue;
    if (preyIsWanted && !isWanted) continue;
    /* A pack it can't draw one out of: going after one would pull them all in */
    const needsPull = isCrowded(npc, other, options.maxCrowd ?? DEFAULT_HUNT_CROWD.max);
    if (needsPull && !canPull(npc, other)) continue;
    /* A lone mob before one it must draw out of a pack, nearest first */
    const isBetter =
      (isWanted && !preyIsWanted) ||
      (preyNeedsPull && !needsPull) ||
      (needsPull === preyNeedsPull && distance < nearest);
    if (!prey || isBetter) {
      preyNeedsPull = needsPull;
      prey = other;
      nearest = distance;
      preyIsWanted = isWanted;
    }
  }
  if (prey) npc.addThreat(prey.id, HUNT_THREAT);
}

/**
 * Whether more than `max` other hostile mobs that attack on sight stand near `prey`: going after it
 * would pull them all in.
 */
function isCrowded(npc: Npc, prey: Npc, max: number) {
  let crowd = 0;
  for (const other of Object.values(npc.world.npcs)) {
    if (other === prey || other === npc || other.room?.name !== npc.room.name) continue;
    if (other.state.isDead || !isNpcAggressive(other) || isAlly(npc.world, npc, other)) continue;
    if (Math.hypot(other.x - prey.x, other.y - prey.y) > DEFAULT_HUNT_CROWD.range) continue;
    if (++crowd > max) return true;
  }
  return false;
}

/** Whether it can draw `prey` out of its pack: some spot near it that no packmate notices. */
function canPull(npc: Npc, prey: Npc) {
  const { pack, notice } = packOf(npc, prey);
  return !!findLureSpot(npc, prey, pack, lureReach(notice), (spot) => npc.canReach(spot));
}

/** What it knows of its prey's pack while it fights it, to draw it out (the `pull` behavior). */
export function sensePull(npc: Npc): NpcSenses["pull"] {
  const prey = npc.world.npcs[npc.threatTargetId() ?? ""];
  if (!prey || prey.state.isDead) return undefined;
  const sense = packOf(npc, prey);
  return sense.pack.length ? sense : undefined;
}

/** How far past a packmate's notice it looks for more of the pack, px. */
const PACK_SCAN = 160;

/**
 * `prey`'s packmates: hostile mobs near it that attack on sight and aren't fighting `npc` yet, and
 * how far `prey` notices foes itself (0 if it only fights back).
 */
function packOf(npc: Npc, prey: Npc): PullSense {
  const pack: PackMob[] = [];
  for (const other of getRoomIndex(npc.world, npc.room.name).npcs.near(prey, PACK_SCAN)) {
    if (other === prey || other === npc || !isNpcAggressive(other)) continue;
    if (other.state.lockedPlayerId === npc.id || isAlly(npc.world, npc, other)) continue;
    pack.push({ x: other.x, y: other.y, radius: aggroRange(other) });
  }
  return { pack, notice: isNpcAggressive(prey) ? aggroRange(prey) : 0 };
}

const aggroRange = (mob: Npc) => calculateNpcAggroRange(mob.baseStats?.level);

/** Out of a fight: hurt below `restBelow`, it rests until back to `restUntil` (shares of max hp). */
function isRecovering(
  npc: Npc,
  options: { restBelow?: number; restUntil?: number },
  wasRecovering: boolean | undefined,
) {
  const share = npc.stats.maxHp ? npc.stats.hp / npc.stats.maxHp : 1;
  const below = options.restBelow ?? DEFAULT_HUNT_REST.below;
  const until = Math.max(below, options.restUntil ?? DEFAULT_HUNT_REST.until);
  return wasRecovering ? share < until : share < below;
}

/** How many levels over its own a mob may be for a hunter to go after it unasked. */
const HUNT_LEVEL_REACH = 2;

/** Threat a hunter starts with on its prey: enough to act on before it fades. */
const HUNT_THREAT = 5;
