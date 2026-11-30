import { spellDetails, type SpellDefinition } from "@/content";

const { delivery, cooldown, invulnerableMs } = spellDetails.dodge;

/**
 * The dodge: a spell whose dash steps the caster straight back (`direction: "back"`), invulnerable
 * for the start of it. Its timings live on the spell in content. The client moves its own hero
 * through it (walls stop it like walking); the server checks the cast, grants the extra move budget
 * and owns the invulnerable window.
 */

/** Ms between rolls. Rolling also drops a held charge, so it can't be kept ready while evading. */
export const DODGE_COOLDOWN = cooldown;
export const DODGE_DURATION = delivery.hitMs;
/** How long, in ms from the start of a roll, hits miss. */
export const DODGE_INVULNERABLE_MS = invulnerableMs;
/** Pixels covered by a full roll in open ground. */
export const DODGE_DISTANCE = (delivery.speed * delivery.hitMs) / 1000;

/** A spell that rolls its caster back (the dodge) rather than flying, swinging or lunging. */
export function isRollSpell(spell: SpellDefinition | undefined) {
  return spell?.delivery.type === "dash" && spell.delivery.direction === "back";
}

export interface DodgeState {
  isDead?: boolean;
  /** When the last roll started, in ms. */
  lastDodge?: number;
  /**
   * When the last roll started as the roller saw the world: earlier than `lastDodge` by how far
   * behind they see others, so a roll timed against a windup on their screen counts on the server.
   */
  dodgeSeenAt?: number;
}

/** True while a roll is in progress: the roller moves at dodge speed. */
export function isDodging(state: DodgeState, now: number) {
  const elapsed = now - (state.lastDodge ?? -Infinity);
  return elapsed >= 0 && elapsed < DODGE_DURATION;
}

/**
 * True from the start of a roll until `DODGE_INVULNERABLE_MS` later, while hits can't land. Timed
 * from when the roller saw it start (`dodgeSeenAt`), so their lag doesn't eat into the window.
 */
export function isDodgeInvulnerable(state: DodgeState, now: number) {
  const elapsed = now - (state.dodgeSeenAt ?? state.lastDodge ?? -Infinity);
  return elapsed >= 0 && elapsed < DODGE_INVULNERABLE_MS;
}

/** Velocity of a roll along `angle` (radians), in pixels per second. */
export function getDodgeVelocity(angle: number) {
  const speed = DODGE_DISTANCE / (DODGE_DURATION / 1000);
  return { x: Math.cos(angle) * speed, y: Math.sin(angle) * speed };
}

/**
 * The most an NPC's hit on a player waits for that player's dodge to arrive, ms. Hits wait for
 * the victim's view lag (see `getHitGraceMs`), never longer than this, so lag can't buy more.
 */
export const DODGE_GRACE_MAX_MS = 150;

/** How long an NPC's hit on a player waits for a dodge still on its way from them, ms. */
export function getHitGraceMs(viewLagMs: number) {
  return Math.min(Math.max(viewLagMs, 0), DODGE_GRACE_MAX_MS);
}

export interface WindupSeenInput {
  /** The windup on the server, ms. */
  windupMs: number;
  /** How long the server's message took to arrive, ms. */
  oneWayMs: number;
  /** How far behind the server the player sees the world: `oneWayMs` plus interpolation, ms. */
  viewLagMs: number;
}

/**
 * How long, from when a player hears of an NPC windup, until the last moment a dodge still beats
 * it: when the hit lands as they see the world, held back no longer than the hit waits for their
 * dodge (`getHitGraceMs`). Their windup bar fills over this, from empty, so it ends right then.
 */
export function getWindupSeenMs({ windupMs, oneWayMs, viewLagMs }: WindupSeenInput) {
  const interpMs = Math.max(0, viewLagMs - oneWayMs);
  const slack = Math.min(interpMs, getHitGraceMs(viewLagMs) - oneWayMs);
  return Math.max(0, windupMs - oneWayMs + slack);
}
