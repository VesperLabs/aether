import type { Point, Rng } from "@/rules/world";
import { behaviorOptions, keepsAway } from "../behavior-options";
import {
  NPC_KITE_MIN_RANGE,
  NPC_KITE_SPEED_RATIO,
  NPC_RETREAT_MS,
  NPC_RETREAT_SPEED_RATIO,
  NPC_STRAFE_SWITCH_MS,
} from "../constants";
import type { NpcMovement } from "../decide";
import { checkInRange, distanceBetween, type Body } from "../range";
import { getIdealDistance } from "../reach";
import { getSwingAim } from "../hand-reach";
import type { BehaviorContext, NpcBehavior } from "./types";

/*
 * The `fight` behavior's moves. How it closes in comes from what it carries: melee closes to
 * reach, ranged weapons and spells close to a clear shot and sidestep, charges lunge (in
 * `decide.ts`). Its options only tune that.
 */

/**
 * Close in on the target and keep with it. Melee keeps closing while it winds up and swings, and
 * moves with its target once in reach; aiming a spell or drawing a bow roots it, as it does a
 * player. Ranged NPCs keep closing (pathing around walls) until they have a clear shot, then
 * sidestep between shots.
 */
export const chase: NpcBehavior = {
  engaged: true,
  score: (ctx) => (ctx.canChase ? 1 : 0),
  move: ({ input, target, standBand, hasClearShot, inMeleeReach }, rng) => {
    // Aiming a spell or drawing a bow roots it, as it does a player; a melee swing never does
    const isRooted = input.state.isAiming && (!!standBand || !!input.state.isAimingCast);
    if (isRooted) return { type: "standStill" };
    /* In reach with no swing spot of its own: up against them, on the side it's on */
    const keep = target && inMeleeReach ? besideTarget(input.npc, target) : undefined;
    // Melee walks its swinging hand, not its body, onto the target. In reach it keeps easing onto
    // that spot rather than stopping dead: against a moving target, stopping each time it got
    // there and starting each time they stepped off was a stutter
    if (!standBand) {
      const aim = (target && getSwingAim(input.npc, target)) ?? keep;
      /* Already up against them: it stays put, never backs off from a foe walking up */
      if (inMeleeReach && !aim) return { type: "standStill" };
      return { type: "chase", pathed: needsPath(input, target), ...(aim && { aim }) };
    }
    if (inMeleeReach) {
      return keep
        ? { type: "chase", pathed: needsPath(input, target), aim: keep }
        : { type: "standStill" };
    }
    if (!hasClearShot) return { type: "chase", pathed: true };
    // Close in until well inside the band, then sidestep there
    const ideal = getIdealDistance(standBand);
    if (distanceBetween(input.npc, target) > (ideal + standBand.max) / 2) {
      return { type: "chase", pathed: needsPath(input, target) };
    }
    return decideStrafe(input, ideal, rng);
  },
};

/** A body's half-width when it doesn't say, px: never walk into the middle of one. */
const MIN_BODY = 8;

/**
 * A spot touching `target` on the side `self` is on, as an offset from the target: undefined when
 * it's already that close, so it stays put rather than step back.
 */
function besideTarget(self: Body, target: Body) {
  const dx = self.x - target.x;
  const dy = self.y - target.y;
  const distance = Math.hypot(dx, dy);
  const touching = (self.bodySize || MIN_BODY) + (target.bodySize || MIN_BODY);
  if (distance <= touching + 2 || !distance) return undefined;
  return { x: (dx / distance) * touching, y: (dy / distance) * touching };
}

/**
 * Whether it must path to `target`: against a wall, or with something in the way. Walking straight
 * until pressed against it, then pathing, then straight again a step off, is a wobble at the rock.
 */
function needsPath(input: BehaviorContext["input"], target: Point | null | undefined) {
  if (input.isNearCollideTile) return true;
  return !!target && !!input.canTravel && !input.canTravel(target);
}

/** Keep sidestepping the same way, switching sides every second or so. */
function decideStrafe(input: BehaviorContext["input"], distance: number, rng: Rng): NpcMovement {
  const { strafeClockwise, nextStrafeAt } = input.state;
  if (nextStrafeAt !== undefined && input.time < nextStrafeAt) {
    return { type: "strafe", clockwise: !!strafeClockwise, distance };
  }
  return {
    type: "strafe",
    clockwise: rng() < 0.5,
    distance,
    nextStrafeAt: input.time + NPC_STRAFE_SWITCH_MS * (0.5 + rng()),
  };
}

/**
 * Badly hurt (below `fleeBelow`): run from the target without turning to fight, slower than walking. Only once per
 * fight and only for `NPC_RETREAT_MS`, then it fights to the end.
 */
export const retreat: NpcBehavior = {
  engaged: true,
  holdsFire: true,
  score: ({ input, canChase }) => {
    const { hp, maxHp } = input.npc.stats ?? {};
    if (!canChase || !maxHp) return 0;
    const { retreatAt } = input.state;
    if (retreatAt !== undefined && input.now - retreatAt >= NPC_RETREAT_MS) return 0;
    const fight = behaviorOptions(input.npc, "fight");
    if (!fight || fight.fleeBelow === undefined) return 0;
    return (hp as number) / maxHp < fight.fleeBelow ? 1.1 : 0;
  },
  move: ({ input }) => ({
    type: "flee",
    speedRatio: NPC_RETREAT_SPEED_RATIO,
    ...(input.state.retreatAt === undefined && { retreatAt: input.now }),
  }),
};

/**
 * Ranged NPCs and casters back away (slower than they walk) when the target closes in, then shoot
 * again. They plant their feet while winding up, so a chaser gets a moment to catch them.
 */
export const kite: NpcBehavior = {
  engaged: true,
  score: ({ input, target, canChase, standBand }) =>
    keepsAway(input.npc) &&
    canChase &&
    !!standBand &&
    standBand.max > NPC_KITE_MIN_RANGE * 2 &&
    checkInRange(input.npc, target, NPC_KITE_MIN_RANGE)
      ? 1.05
      : 0,
  // Roots while it aims, as everything aiming does
  move: ({ input }) =>
    input.state.isAiming
      ? { type: "standStill" }
      : { type: "flee", speedRatio: NPC_KITE_SPEED_RATIO },
};
