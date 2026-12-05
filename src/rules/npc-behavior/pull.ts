import type { Point } from "@/rules/world";

/*
 * Pulling: how a hunter takes one mob out of a pack, as a player would. It draws its prey from a
 * spot outside every packmate's notice, then backs the fight away from the pack before it fights.
 */

/** A mob that attacks on sight near the hunter's prey, and how far it notices foes, px. */
export interface PackMob extends Point {
  radius: number;
}

/** What a hunter senses about its prey's pack, refreshed with its hunt. */
export interface PullSense {
  /** The prey's packmates that attack on sight, not already fighting the hunter. */
  pack: PackMob[];
  /** How far the prey itself notices foes, px: 0 if it only fights back. */
  notice: number;
}

/** Room it keeps from a packmate's notice, px: they wander, and the sense is a few ticks old. */
const PULL_MARGIN = 16;
/** Of its prey's notice, how far in it stands to draw it: well inside, so it comes. */
const LURE_SHARE = 0.8;
/** How many spots round its prey it weighs to lure from. */
const LURE_ANGLES = 16;
/** How far ahead it backs away from the pack each tick's choice, px. */
const DRAG_STEP = 48;

/** Is `point` inside any packmate's notice (plus `margin`)? */
export function isInPackReach(point: Point, pack: readonly PackMob[], margin = PULL_MARGIN) {
  return pack.some((mob) => Math.hypot(point.x - mob.x, point.y - mob.y) < mob.radius + margin);
}

/**
 * Where to draw `prey` from, within `reach` of it: the spot nearest `hunter` that no packmate
 * notices, or undefined if every spot is noticed. Its own spot, if it already is one.
 */
export function findLureSpot(
  hunter: Point,
  prey: Point,
  pack: readonly PackMob[],
  reach: number,
  canTravel: (to: Point) => boolean = () => true,
): Point | undefined {
  if (!(reach > 0)) return undefined;
  const fromPrey = Math.hypot(hunter.x - prey.x, hunter.y - prey.y);
  if (fromPrey <= reach && !isInPackReach(hunter, pack)) return { x: hunter.x, y: hunter.y };
  let best: Point | undefined;
  let bestDistance = Infinity;
  const distance = reach * LURE_SHARE;
  for (let i = 0; i < LURE_ANGLES; i++) {
    const angle = (i / LURE_ANGLES) * Math.PI * 2;
    const spot = { x: prey.x + Math.cos(angle) * distance, y: prey.y + Math.sin(angle) * distance };
    if (isInPackReach(spot, pack) || !canTravel(spot)) continue;
    const away = Math.hypot(spot.x - hunter.x, spot.y - hunter.y);
    if (away < bestDistance) {
      best = spot;
      bestDistance = away;
    }
  }
  return best;
}

/**
 * A step away from the pack's middle, to fight its prey out of their notice: straight away when
 * it can go there, else turned as little as it must. Undefined when hemmed in.
 */
function dragAwaySpot(
  hunter: Point,
  pack: readonly PackMob[],
  canTravel: (to: Point) => boolean = () => true,
): Point | undefined {
  if (!pack.length) return undefined;
  const cx = pack.reduce((sum, mob) => sum + mob.x, 0) / pack.length;
  const cy = pack.reduce((sum, mob) => sum + mob.y, 0) / pack.length;
  const away = Math.atan2(hunter.y - cy, hunter.x - cx);
  for (const turn of [0, 0.5, -0.5, 1, -1, 1.5, -1.5]) {
    const angle = away + turn;
    const spot = {
      x: hunter.x + Math.cos(angle) * DRAG_STEP,
      y: hunter.y + Math.sin(angle) * DRAG_STEP,
    };
    if (canTravel(spot)) return spot;
  }
  return undefined;
}

/**
 * Where a hunter goes to keep its fight with `prey` clear of the pack: a lure spot while its prey
 * still stands among them, a step away while it is itself too near them, else undefined (fight).
 */
export function decidePull(
  hunter: Point,
  prey: Point,
  sense: PullSense | undefined,
  reach: number,
  canTravel?: (to: Point) => boolean,
): { phase: "lure" | "drag"; to: Point } | undefined {
  if (!sense?.pack.length) return undefined;
  if (isInPackReach(prey, sense.pack, 0)) {
    const to = findLureSpot(hunter, prey, sense.pack, reach, canTravel);
    return to && { phase: "lure", to };
  }
  if (isInPackReach(hunter, sense.pack)) {
    const to = dragAwaySpot(hunter, sense.pack, canTravel);
    return to && { phase: "drag", to };
  }
  return undefined;
}

/** How far a hunter can draw its prey from: its notice, or as far as it shoots. */
export const lureReach = (notice: number, shotReach = 0) => Math.max(notice, shotReach);
