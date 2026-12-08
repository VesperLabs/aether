import { spellDetails } from "@/content";

const { speed, hitMs } = spellDetails.tackle.delivery;

/**
 * The lunge: a spell that dashes its caster along the aimed angle, hitting whoever it runs
 * through. Warriors and mobs cast the same one. Its length and speed come from the spell's own
 * dash (`hitMs` and `speed`), so tuning it in content tunes both.
 */

/** How long the dash lasts, in ms. */
export const LUNGE_DURATION = hitMs;
/** Pixels covered by a full lunge in open ground. */
export const LUNGE_DISTANCE = (speed * LUNGE_DURATION) / 1000;

/** An aimed lunge carries on this far past its target, so one running away is still reached. */
export const LUNGE_OVERSHOOT = 12;
/** The furthest an aimed lunge goes, in pixels. */
export const LUNGE_MAX_DISTANCE = 96;
/**
 * The hit area rides this far past the front of the caster's feet, along the lunge: it covers
 * what's in front, and makes up for the server seeing a dashing player a few pixels behind.
 */
const LUNGE_HIT_PAST_FEET = 8;

/** The parts of a body its lunge's hit is fitted to. */
export interface LungeBody {
  /** Its feet's radius. */
  bodySize: number;
  hitBoxSize: { width: number };
}

/** Where a lunge's hit rides and how big it is. */
export interface LungeHit {
  /** How far ahead of the caster's centre, along the lunge. */
  lead: number;
  radius: number;
}

/**
 * A lunge's hit, fitted to its caster's body: just past the front of its feet, and as wide as its
 * hit box, so whatever its body runs over is hit. Never narrower than the spell's own `size`.
 */
export function getLungeHit(body: LungeBody, size: number): LungeHit {
  return {
    lead: body.bodySize + LUNGE_HIT_PAST_FEET,
    radius: Math.max(size, body.hitBoxSize.width / 2),
  };
}

export interface LungeState {
  /** When the last lunge started, in ms. */
  lungeAt?: number;
  /** Which way it heads, in radians. */
  lungeAngle?: number;
  /** How long it lasts, in ms; unset means `LUNGE_DURATION`. */
  lungeMs?: number;
}

/** How long a lunge lasts if it ends at `now`: one that doesn't pierce stops on the first foe. */
export function endedLungeMs(state: LungeState, now: number) {
  return Math.max(0, now - (state.lungeAt ?? now));
}

/** True while a lunge is carrying its caster forward. */
export function isLunging(state: LungeState, now: number) {
  const elapsed = now - (state.lungeAt ?? -Infinity);
  return elapsed >= 0 && elapsed < (state.lungeMs ?? LUNGE_DURATION);
}

/**
 * How long a lunge lasts. Without a target it is the full length. Aimed at a target `distance`
 * away (NPCs, who strike after a windup the target spent moving), it reaches just past them, from
 * half the full length up to `LUNGE_MAX_DISTANCE`.
 */
export function getLungeDuration(distance?: number) {
  if (distance === undefined) return LUNGE_DURATION;
  const pixels = Math.min(
    LUNGE_MAX_DISTANCE,
    Math.max(LUNGE_DISTANCE / 2, distance + LUNGE_OVERSHOOT),
  );
  return (pixels / speed) * 1000;
}

/** Velocity of a lunge along `angle` (radians), in pixels per second. */
export function getLungeVelocity(angle: number) {
  return { x: Math.cos(angle) * speed, y: Math.sin(angle) * speed };
}
