import { NPC_WANDER_SPEED_DIVISOR } from "./constants";

/*
 * How an NPC passes the time: a few unhurried steps one way, a pause, then a few more. A party
 * adventurer mills while its player stands still; a wandering mob ambles about this way too, so
 * it never spins on the spot.
 */

/** Velocity and facing to set. A missing field is left as it is. */
interface WanderChange {
  vx?: number;
  vy?: number;
  direction?: "left" | "right" | "up" | "down";
}

/** A wander change, plus when to make the next one (unset while it keeps going). */
export type WanderStep = WanderChange & { nextWanderAt?: number };

/** How long one stroll lasts and the pause between strolls, ms: each from the first to the second. */
export interface MillPace {
  stroll: readonly [number, number];
  pause: readonly [number, number];
}

/** A party adventurer: short strolls, long pauses, staying near its player. */
const MILL_PACE: MillPace = { stroll: [500, 1100], pause: [1500, 3500] };

const between = ([min, max]: readonly [number, number], rng: () => number) =>
  min + (max - min) * rng();

export interface MillInput {
  time: number;
  /** When it next changes from strolling to pausing or back. Unset means now. */
  nextWanderAt?: number;
  walkSpeed: number;
  /** Whether it is strolling now. */
  moving: boolean;
}

/** Keeps on as it is until its time is up; then a pause after a stroll, or a stroll after a pause. */
export function decideMill(
  input: MillInput,
  rng: () => number,
  pace: MillPace = MILL_PACE,
): WanderStep {
  const { time, nextWanderAt, walkSpeed, moving } = input;
  if (nextWanderAt !== undefined && time < nextWanderAt) return {};
  if (moving) return { vx: 0, vy: 0, nextWanderAt: time + between(pace.pause, rng) };
  const angle = rng() * Math.PI * 2;
  const speed = walkSpeed / NPC_WANDER_SPEED_DIVISOR;
  const vx = Math.cos(angle) * speed;
  const vy = Math.sin(angle) * speed;
  const direction =
    Math.abs(vx) > Math.abs(vy) ? (vx < 0 ? "left" : "right") : vy < 0 ? "up" : "down";
  return { vx, vy, direction, nextWanderAt: time + between(pace.stroll, rng) };
}
