import {
  beginCast,
  getCastCharge,
  getCastFacing,
  isBusy,
  restartCast,
  stepCast,
  type PendingCast,
} from "@/rules/combat";
import {
  getCastTime,
  isChannelledAbility,
  isChargedAbility,
  type AbilitySlot,
} from "@/rules/spells";
import type { ServerCharacter } from "../character";
import { queueSpellDoubleStrike } from "./double-strike";
import { castSpell } from "./swing";

export type CharacterCast = PendingCast<AbilitySlot>;

/** Whether this ability takes time to cast, rather than firing as soon as it is used. */
export function hasCastTime(player: ServerCharacter, abilitySlot: AbilitySlot | undefined) {
  return !!player.getAbilityDetails(abilitySlot).cast?.castTime;
}

function emitCancelled(player: ServerCharacter) {
  if (!player.roomName) return;
  player.world.events.emit("characterCastCancelled", {
    characterId: player.characterId,
    roomName: player.roomName,
  });
}

/** Mid-cast the body faces the aim: the server sets it, so everyone sees the same caster. */
export function faceCastAim(player: ServerCharacter) {
  if (player.pendingCast) player.direction = getCastFacing(player.state.lastAngle ?? 0);
}

/**
 * Starts a timed spell. Nothing is paid until it lands, so a cancelled cast costs nothing. False
 * when refused: a player's client rooted itself when it asked, so its handler must free it.
 */
export function startCast(
  player: ServerCharacter,
  abilitySlot: AbilitySlot,
  /**
   * NPC pacing, not rules: `extraMs` is an extra beat to dodge on a cast that lands on its own;
   * `showMs` is how long its bar fills when it lets go of a charged one early.
   */
  { extraMs = 0, showMs }: { extraMs?: number; showMs?: number } = {},
): boolean {
  const ability = player.getAbilityDetails(abilitySlot);
  const cast = beginCast(
    abilitySlot,
    {
      isCasting: isBusy({
        isCasting: !!player.pendingCast,
        isHoldingAttack: player.state.isHoldingAttack,
      }),
      isMoving: !!(player.vx || player.vy),
      canAfford: !!player.canCastSpell(abilitySlot, false),
      roomName: player.roomName ?? undefined,
      castMs: getCastTime(ability, player.stats) + extraMs,
      isCharged: isChargedAbility(ability),
    },
    player.world.now(),
  );
  if (!cast?.roomName) return false;
  player.pendingCast = cast;
  const channel = ability.spell?.channel;
  if (channel) player.addBuff({ name: channel, level: ability.level ?? 1, caster: player });
  faceCastAim(player);
  player.world.events.emit("characterCastStarted", {
    characterId: player.characterId,
    roomName: cast.roomName,
    kind: "cast",
    castMs: showMs ?? cast.landsAt - player.world.now(),
    isCharged: cast.isCharged,
  });
  return true;
}

/**
 * A roll drops whatever the player holds charged, a swing or a cast: it starts again from nothing,
 * still held. Everyone sees the cast's bar start over.
 */
export function dropHeldCharge(player: ServerCharacter, now: number) {
  if (player.state.chargeStartedAt !== undefined) player.state.chargeStartedAt = now;
  const cast = player.pendingCast;
  if (!cast || !player.roomName) return;
  player.pendingCast = restartCast(cast, now);
  player.world.events.emit("characterCastStarted", {
    characterId: player.characterId,
    roomName: player.roomName,
    kind: "cast",
    castMs: cast.landsAt - cast.startedAt,
    isCharged: cast.isCharged,
  });
}

/** Calls off the cast in progress, if there is one. */
export function cancelCast(player: ServerCharacter) {
  if (!player.pendingCast) return;
  endChannel(player);
  player.pendingCast = undefined;
  emitCancelled(player);
}

/** Takes off the buff a channelled cast wears (a bandage's heal) as the cast ends. */
function endChannel(player: ServerCharacter) {
  const cast = player.pendingCast;
  const channel = cast && player.getAbilityDetails(cast.abilitySlot).spell?.channel;
  if (channel) player.expireBuff(channel);
}

/** Each tick: a stun, death or a room change cancels the cast; otherwise it may land. */
export function updateCast(player: ServerCharacter) {
  const cast = player.pendingCast;
  if (!cast) return;
  const step = stepCast(
    cast,
    {
      isDead: player.state.isDead,
      isStunned: player.hasBuff("stun"),
      roomName: player.roomName ?? undefined,
    },
    player.world.now(),
  );
  if (step === "cancel") return cancelCast(player);
  if (step === "wait") return;
  landCast(player);
}

/**
 * Lets go of a charged cast: it fires now, aimed at `castAngle`, as full as it got on the server's
 * clock. A channelled one (a bandage) ends now, keeping what it did so far. Any other cast lands on
 * its own, so this leaves it be.
 */
export function releaseCast(player: ServerCharacter, castAngle?: number, heldMs?: number | null) {
  const cast = player.pendingCast;
  if (cast && !cast.isCharged && isChannelledAbility(player.getAbilityDetails(cast.abilitySlot))) {
    return landCast(player);
  }
  if (!cast?.isCharged) return;
  if (castAngle !== undefined) player.state.lastAngle = castAngle;
  landCast(player, getCastCharge(cast, player.world.now(), heldMs));
}

function landCast(player: ServerCharacter, charge?: number) {
  const cast = player.pendingCast;
  if (!cast) return;
  endChannel(player);
  player.pendingCast = undefined;
  const { abilitySlot } = cast;
  const castAngle = player.state.lastAngle ?? 0;
  const landed = castSpell(player, { abilitySlot, castAngle, charge, isLanding: true });
  if (!landed) return emitCancelled(player);
  if (charge !== undefined) queueSpellDoubleStrike(player, { abilitySlot, castAngle, charge });
  if (!player.roomName) return;
  player.world.events.emit("characterCastLanded", {
    characterId: player.characterId,
    roomName: player.roomName,
    abilitySlot,
    castAngle,
    shotId: landed.shotId,
  });
}
