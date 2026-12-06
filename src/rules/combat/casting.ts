import { getCharacterDirection, type CardinalDirection } from "@/rules/world";
import { getCharge, trustHeldMs } from "./charge";

/*
 * Timed casts. A charged spell (one that does damage) fills over `castMs` while it is held and fires
 * when let go, as strong as it got: a tap at its min, a full charge at its max. Any other spell (a
 * buff, a dash) fires on its own `castMs` after it starts. The caster is rooted for the whole cast
 * and faces where it aims, until the spell fires or something calls it off. The server runs these
 * for every caster (players now, bots later), so they all stand and turn the same way.
 */

/** A spell being cast: it fires at `landsAt` unless something cancels it first. */
export interface PendingCast<Slot = number | string> {
  abilitySlot: Slot;
  startedAt: number;
  /** A full charge for a charged spell; when it fires for any other. */
  landsAt: number;
  /** Held until let go, rather than firing at `landsAt`. */
  isCharged?: boolean;
  roomName?: string;
}

/**
 * One action at a time: while a character charges its weapon (a bow drawn, a swing held) or casts
 * a timed spell, it starts no other spell. Only a roll (the dodge) cuts in, and attacking calls a
 * spell off.
 */
export function isBusy({
  isCasting,
  isHoldingAttack,
}: {
  isCasting: boolean;
  isHoldingAttack?: boolean;
}) {
  return isCasting || !!isHoldingAttack;
}

/** What starting a cast needs to know about the caster. */
export interface CastStart {
  isCasting: boolean;
  isMoving: boolean;
  canAfford: boolean;
  roomName?: string;
  castMs?: number;
  /** Held and let go (see `PendingCast.isCharged`). */
  isCharged?: boolean;
}

/** The cast to start, or undefined when it is refused: already casting, moving, short or nowhere. */
export function beginCast<Slot>(
  abilitySlot: Slot,
  { isCasting, isMoving, canAfford, roomName, castMs, isCharged }: CastStart,
  now: number,
): PendingCast<Slot> | undefined {
  if (!roomName || !castMs || isCasting || isMoving || !canAfford) return undefined;
  return { abilitySlot, startedAt: now, landsAt: now + castMs, isCharged, roomName };
}

/** 0 to 1: how far a charged cast has filled by `now`, going by its client's timing (`trustHeldMs`). */
export function getCastCharge(
  cast: PendingCast<unknown>,
  now: number,
  clientHeldMs?: number | null,
) {
  const heldMs = trustHeldMs(Math.max(0, now - cast.startedAt), clientHeldMs) ?? 0;
  return getCharge(now - heldMs, now, cast.landsAt - cast.startedAt);
}

/** What can happen to a cast this tick. */
export type CastStep = "wait" | "cancel" | "land";

/**
 * A stun, death or room change calls the cast off; otherwise it lands once its time is up. A
 * charged cast never lands on its own: it waits to be let go.
 */
export function stepCast(
  cast: PendingCast<unknown>,
  caster: { isDead?: boolean; isStunned: boolean; roomName?: string },
  now: number,
): CastStep {
  if (caster.isDead || caster.isStunned || caster.roomName !== cast.roomName) return "cancel";
  if (cast.isCharged) return "wait";
  return now < cast.landsAt ? "wait" : "land";
}

/**
 * A caster mid-cast can't walk: there are no walking cast animations. A roll still carries them
 * (it restarts the cast, see `restartCast`), as it does a held bow.
 */
export function isCastRooted(cast: PendingCast<unknown> | undefined, isRolling = false) {
  return !!cast && !isRolling;
}

/** The same cast begun again at `now`: a roll drops a held charge, a cast's as a swing's. */
export function restartCast<Slot>(cast: PendingCast<Slot>, now: number): PendingCast<Slot> {
  return { ...cast, startedAt: now, landsAt: now + (cast.landsAt - cast.startedAt) };
}

/** The way a caster's body faces while it aims a cast at `angle` (radians). */
export function getCastFacing(angle: number): CardinalDirection {
  return getCharacterDirection({ x: 0, y: 0 }, { x: Math.cos(angle), y: Math.sin(angle) });
}
