import type { Npc } from "./npc";
import { findCharacter } from "./find-character";
import type { ServerCharacter } from "./character";
import { getRoomIndex } from "./room-index";
import {
  arrive,
  capToReach,
  decideTalkingEnded,
  fleeAround,
  getStepInDistance,
  getStepInVelocity,
  leadNpcChase,
  nextOutOfStride,
  NPC_CHASE_SPEED_RATIO,
  NPC_STRAFE_SPEED_RATIO,
  SKITTISH_ARRIVED,
  STALL_PATH_MS,
  trackWalk,
  type WalkProgress,
  seek,
  separate,
  steerWithSeparation,
  strafeAround,
  type NpcMovement,
  type Velocity,
} from "@/rules/npc-behavior";
import {
  getKnockbackVelocity,
  getDodgeVelocity,
  isDodging,
  getLungeVelocity,
  hasClearWalk,
  hasLineOfSight,
  isOutOfHabitat,
  isOutOfMap,
  planNextWaypoint,
} from "@/rules/movement";
import { getCharacterDirection, getStickyDirection, type Point } from "@/rules/world";

/** NPCs closer than this push apart while walking, so packs spread out instead of stacking. */
const NPC_SEPARATION_RADIUS = 20;
/** How hard that push steers, as a share of walk speed. */
const NPC_SEPARATION_STRENGTH = 0.6;

/** How far ahead a wandering NPC looks for the map's edge, in seconds of its walk. */
const WANDER_LOOKAHEAD_S = 0.25;

/** How long, in ms, an NPC keeps a new facing before it may turn again, so it never jitters. */
const FACING_HOLD_MS = 250;
/** When each NPC last turned. */
const turnedAt = new WeakMap<Npc, number>();

/** Turns the NPC toward `point`, unless it turned too recently or the point barely differs. */
function face(npc: Npc, point: Point) {
  const next = getStickyDirection(npc.direction, npc, point);
  if (next === npc.direction) return;
  const now = npc.world.now();
  const last = turnedAt.get(npc);
  if (last !== undefined && now - last < FACING_HOLD_MS) return;
  npc.direction = next;
  turnedAt.set(npc, now);
}

/** Where each NPC last made headway, and until when it paths after stalling against a wall. */
const walks = new WeakMap<Npc, { progress?: WalkProgress; pathUntil?: number }>();

/**
 * Whether it should path this tick: it meant to walk last tick and has gone nowhere for a moment,
 * or did so lately. Stalling also drops its old path, so the next search starts from here.
 */
function isStalled(npc: Npc) {
  const now = npc.world.now();
  const walk = walks.get(npc) ?? {};
  const walking = !!(npc.vx || npc.vy);
  const { progress, stalled } = trackWalk(walk.progress, npc, walking, now);
  walk.progress = progress;
  /* Only a wall stalls it: shoved about by neighbours in a scrum, pathing won't help */
  if (stalled && npc.isNearCollideTile()) {
    walk.pathUntil = now + STALL_PATH_MS;
    npc.pathPlan = undefined;
  }
  walks.set(npc, walk);
  return (walk.pathUntil ?? -Infinity) > now;
}

/** Carries out the movement the behavior rules chose, as velocity and facing on the NPC. */
export function performNpcMovement(
  npc: Npc,
  movement: NpcMovement,
  targetPlayer: ServerCharacter | undefined,
  leader: Point | null | undefined,
) {
  endEscapeOnArrival(npc);
  /* A roll takes over its feet, whatever it chose: straight back, still facing its foe */
  if (isDodging(npc.state, npc.world.now())) {
    ({ x: npc.vx, y: npc.vy } = getDodgeVelocity(npc.state.dodgeAngle ?? 0));
    return;
  }
  /* Pressed against a wall it didn't see coming: it paths round, whatever it was asked */
  const mustPath = isStalled(npc);
  switch (movement.type) {
    case "standStill":
      return standStill(npc);
    case "chase": {
      if (!targetPlayer) return standStill(npc);
      // Shifted by its aim, so a swinging hand (not its body) arrives on the target
      const { x: ax, y: ay } = movement.aim ?? { x: 0, y: 0 };
      const target = { ...targetPlayer, x: targetPlayer.x + ax, y: targetPlayer.y + ay };
      // In the open it heads where the target is going; around walls, straight for them. Lining
      // up a swing, it eases onto its spot instead of overshooting into the target's body.
      if (movement.pathed || mustPath) return walkToPathed(npc, target, NPC_CHASE_SPEED_RATIO);
      const lead = leadNpcChase(npc, target, walkSpeedOf(npc));
      return walkTo(npc, lead, NPC_CHASE_SPEED_RATIO, !!movement.aim);
    }
    case "returnToSpawn":
      return movement.pathed || mustPath ? walkToPathed(npc, npc.home()) : walkTo(npc, npc.home());
    case "walkTo":
      return movement.pathed || mustPath
        ? walkToPathed(npc, movement.to)
        : walkTo(npc, movement.to);
    case "follow":
      if (!leader) return standStill(npc);
      // Paths only when far behind, or when a wall stands right in the way: walking straight at
      // it and only pathing once pressed against it flips between the two, which is the wiggle.
      // It looks at its leader, not the next tile centre, so stepping round a corner never turns
      // it around.
      return movement.pathed ||
        mustPath ||
        !hasClearWalk(npc.movementMap().grid, npc, leader, npc.bodySize)
        ? walkToPathed(npc, leader, 1, leader)
        : walkTo(npc, leader, 1, false, leader);
    case "flee": {
      if (movement.retreatAt !== undefined) npc.state.retreatAt = movement.retreatAt;
      if (!targetPlayer) return standStill(npc);
      return steer(
        npc,
        fleeAround(
          npc,
          targetPlayer,
          npc.stats.walkSpeed * (movement.speedRatio ?? 1),
          (point) => isOutOfMap(npc.movementMap(), point.x, point.y),
          { vx: npc.vx, vy: npc.vy },
          npc.bodySize,
        ),
      );
    }
    case "escape":
      if (movement.scaredAt !== undefined) npc.state.scaredAt = movement.scaredAt;
      npc.state.escapeTo = movement.to;
      return walkTo(npc, movement.to, movement.speedRatio);
    case "lunge": {
      // Straight along the aim: no separation pushing it off the line the player is dodging
      const { x: vx, y: vy } = getLungeVelocity(movement.angle);
      npc.vx = vx;
      npc.vy = vy;
      npc.direction = getCharacterDirection(npc, { x: npc.x + vx, y: npc.y + vy });
      return;
    }
    case "stepIn": {
      // Along the swing's aim, still facing the way it swings
      const { angle, distance, elapsed } = movement;
      ({ x: npc.vx, y: npc.vy } = getStepInVelocity(angle, distance, elapsed));
      return;
    }
    case "knockback": {
      // Shoved straight back, still facing the way it was
      const { x: vx, y: vy } = getKnockbackVelocity(movement.angle, movement.elapsed);
      npc.vx = vx;
      npc.vy = vy;
      return;
    }
    case "strafe":
      if (!targetPlayer) return standStill(npc);
      return strafe(npc, targetPlayer, movement);
    case "waitAtSpawn":
      npc.timers.after(movement.faceDownAfterMs, () => {
        npc.direction = "down";
      });
      return standStill(npc);
    case "talk":
      npc.direction = movement.face;
      return checkTalking(npc);
    case "wander": {
      const { type: _type, nextWanderAt, ...change } = movement;
      if (nextWanderAt !== undefined) npc.state.nextWanderAt = nextWanderAt;
      Object.assign(npc, change);
      /* A stroll that would carry it off the map, or out of the water, stops at the edge */
      const ahead = {
        x: npc.x + npc.vx * WANDER_LOOKAHEAD_S,
        y: npc.y + npc.vy * WANDER_LOOKAHEAD_S,
      };
      if ((npc.vx || npc.vy) && isOutOfHabitat(npc.room.map, ahead, npc.habitat)) {
        npc.vx = 0;
        npc.vy = 0;
      }
      return;
    }
  }
}

/** At its escape spot the escape is over, so nothing (a leash walking it home) can restart it. */
function endEscapeOnArrival(npc: Npc) {
  const to = npc.state.escapeTo;
  if (to && Math.hypot(to.x - npc.x, to.y - npc.y) <= SKITTISH_ARRIVED) {
    npc.state.escapeTo = undefined;
  }
}

/**
 * Sets `base` as the velocity, pushed apart from nearby NPCs, and faces the way it means to go:
 * the push is a shove, not a heading, and turning with it spins a crowd on a diagonal. `facing`
 * overrides where it looks (a strafer watches its target).
 */
function steer(npc: Npc, base: Velocity, facing?: Point) {
  const neighbors = getRoomIndex(npc.world, npc.room.name).npcs.near(npc, NPC_SEPARATION_RADIUS);
  const { vx, vy } = steerWithSeparation(
    base,
    separate(npc, neighbors, NPC_SEPARATION_RADIUS),
    npc.stats.walkSpeed * NPC_SEPARATION_STRENGTH,
  );
  npc.vx = vx;
  npc.vy = vy;
  face(npc, facing ?? { x: npc.x + base.vx, y: npc.y + base.vy });
}

/**
 * Sidesteps around `target`, facing it, drifting back toward `distance` from it so it stays in
 * range, and switches sides when a wall would block its path or its shot.
 */
function strafe(
  npc: Npc,
  target: Point,
  {
    clockwise,
    distance,
    nextStrafeAt,
  }: { clockwise: boolean; distance: number; nextStrafeAt?: number },
) {
  if (nextStrafeAt !== undefined) npc.state.nextStrafeAt = nextStrafeAt;
  const speed = npc.stats.walkSpeed * NPC_STRAFE_SPEED_RATIO;
  // A step into a wall, or one that puts a wall between it and the target, counts as blocked
  const isBlocked = ({ vx, vy }: Velocity) => {
    const ahead = (npc.bodySize + 16) / speed;
    const next = { x: npc.x + vx * ahead, y: npc.y + vy * ahead };
    return (
      isOutOfMap(npc.movementMap(), next.x, next.y) ||
      !hasLineOfSight(npc.room.map.grid, next, target)
    );
  };
  const step = strafeAround(npc, target, { clockwise, distance, speed }, isBlocked);
  npc.state.strafeClockwise = step.clockwise;
  steer(npc, step.velocity, target);
}

/**
 * Walks to `coords` at `speedRatio` of its walk speed; `arriving` slows down to stop there (see
 * `arrive`), and `facing` is where it looks (the way it walks when left out).
 */
function walkTo(npc: Npc, coords: Point, speedRatio = 1, arriving = false, facing?: Point) {
  const speed = walkSpeedOf(npc) * speedRatio;
  const base = arriving ? arrive(npc, coords, speed) : seek(npc, coords, speed);
  steer(npc, capToReach(npc, coords, base, tickSeconds(npc)), facing);
}

/** How long a tick is, s: how far its velocity carries it before it next decides. */
const tickSeconds = (npc: Npc) => (npc.world.tickHealth?.targetTickMs ?? 50) / 1000;

/**
 * How fast it walks: its own pace, a companion's too. One left far behind is brought to its owner
 * (`keepOwnedNear`), so a slow one never gets lost.
 */
function walkSpeedOf(npc: Npc) {
  return npc.stats.walkSpeed;
}

/** Walks to the next tile on the way to `target`, found on the tick before, looking at `facing`. */
function walkToPathed(npc: Npc, target: Point, speedRatio = 1, facing?: Point) {
  /* Paths are laid for walkers; a swimmer heads straight there and stops at the bank */
  if (npc.habitat === "water") return walkTo(npc, target, speedRatio, false, facing);
  /* The path is kept between ticks and searched again only when stale, or the target moved off it */
  const planned = planNextWaypoint(
    npc.room.pathfinder,
    npc.pathPlan,
    npc,
    target,
    npc.world.now(),
    npc.bodySize,
  );
  const { plan } = planned;
  let { next } = planned;
  /* Points within a tick's stride are as good as reached: a fast walker never turns back for one */
  const waypoints = plan.waypoints ?? [];
  const stride = walkSpeedOf(npc) * speedRatio * tickSeconds(npc);
  const skip = next ? nextOutOfStride(npc, waypoints, stride) : 0;
  npc.pathPlan = skip ? { ...plan, waypoints: waypoints.slice(skip) } : plan;
  next = skip ? waypoints[skip] : next;
  // No way around (the target stands in a wall, or past the search limit): head straight for it
  if (!next) return walkTo(npc, target, speedRatio, false, facing);
  walkTo(npc, next, speedRatio, false, facing);
}

function standStill(npc: Npc) {
  npc.vx = 0;
  npc.vy = 0;
}

/** Stands still for its talkers, and stops talking to anyone who walked off. */
function checkTalking(npc: Npc) {
  standStill(npc);
  const ended = decideTalkingEnded(npc, npc.talkingIds, (id) => findCharacter(npc.world, id));
  for (const playerId of ended) {
    const index = npc.talkingIds.indexOf(playerId);
    if (index !== -1) npc.talkingIds.splice(index, 1);
  }
}

/**
 * As a melee swing fires, surges the NPC toward where it aimed, up to the target's body (see
 * `npc-behavior/step-in.ts`). Not for ranged shots, nor a swing a stun called off.
 */
export function stepIntoSwing(npc: Npc, target: Point & { bodySize?: number }, angle: number) {
  const now = npc.world.now();
  if (npc.state.lastAttack !== now || npc.hasRangedWeapon() || npc.hasBuff("stun")) return;
  const gap =
    Math.hypot(target.x - npc.x, target.y - npc.y) - npc.bodySize - (target.bodySize ?? 0);
  npc.state.stepInAt = now;
  npc.state.stepInAngle = angle;
  npc.state.stepInDistance = getStepInDistance(gap);
}
