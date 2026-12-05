import { NPC_WANDER_SPEED_DIVISOR } from "./constants";
import type { WanderStep } from "./wander";

/*
 * How a party adventurer passes the time while its player stands still: a few unhurried steps one
 * way, a pause, then a few more, never the twitchy turns of a wander.
 */

/** How long one stroll lasts, ms: from the first to the second. */
const STROLL_MS = [500, 1100] as const;
/** How long it pauses between strolls, ms. */
const PAUSE_MS = [1500, 3500] as const;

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
export function decideMill(input: MillInput, rng: () => number): WanderStep {
  const { time, nextWanderAt, walkSpeed, moving } = input;
  if (nextWanderAt !== undefined && time < nextWanderAt) return {};
  if (moving) return { vx: 0, vy: 0, nextWanderAt: time + between(PAUSE_MS, rng) };
  const angle = rng() * Math.PI * 2;
  const speed = walkSpeed / NPC_WANDER_SPEED_DIVISOR;
  const vx = Math.cos(angle) * speed;
  const vy = Math.sin(angle) * speed;
  const direction =
    Math.abs(vx) > Math.abs(vy) ? (vx < 0 ? "left" : "right") : vy < 0 ? "up" : "down";
  return { vx, vy, direction, nextWanderAt: time + between(STROLL_MS, rng) };
}
