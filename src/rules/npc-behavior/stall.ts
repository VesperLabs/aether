import type { Point } from "@/rules/world";

/*
 * A walker pressed against a wall keeps its velocity but goes nowhere. Watching its progress, a
 * few comparisons a tick, tells the host to path round instead of pushing for seconds.
 */

/** Moving less than this, px, counts as getting nowhere. */
const STALL_PX = 4;
/** Getting nowhere this long, ms, while trying to walk, it is stalled. */
const STALL_MS = 400;
/** Once stalled, how long it paths whatever it was asked, ms. */
export const STALL_PATH_MS = 3000;

/** Where it last got somewhere, and when. */
export interface WalkProgress {
  x: number;
  y: number;
  at: number;
}

/**
 * Its progress after a tick at `self`, `walking` when it meant to move: `stalled` once it has
 * meant to and gone nowhere for `STALL_MS`. Standing still on purpose never counts.
 */
export function trackWalk(
  progress: WalkProgress | undefined,
  self: Point,
  walking: boolean,
  now: number,
): { progress: WalkProgress; stalled: boolean } {
  const fresh = { x: self.x, y: self.y, at: now };
  if (!walking || !progress) return { progress: fresh, stalled: false };
  if (Math.hypot(self.x - progress.x, self.y - progress.y) > STALL_PX) {
    return { progress: fresh, stalled: false };
  }
  if (now - progress.at < STALL_MS) return { progress, stalled: false };
  return { progress: fresh, stalled: true };
}
