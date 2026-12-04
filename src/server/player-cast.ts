import {
  beginCast,
  getCastCharge,
  getCastFacing,
  restartCast,
  stepCast,
  type PendingCast,
} from "@/rules/combat";
import { getCastTime, isChargedAbility, type AbilitySlot } from "@/rules/spells";
import type { Player } from "./player";

export type PlayerCast = PendingCast<AbilitySlot>;

/** Whether this ability takes time to cast, rather than firing as soon as it is used. */
export function hasCastTime(player: Player, abilitySlot: AbilitySlot | undefined) {
  return !!player.getAbilityDetails(abilitySlot).cast?.castTime;
}

/** Only the sender hears it, so a client waiting on a cast it won't get is freed without telling the room. */
export function emitCastRefused(player: Player) {
  player.world.io.to(player.socketId).emit("characterCastCancelled", { id: player.socketId });
}

function emitCancelled(player: Player) {
  if (!player.roomName) return;
  player.world.events.emit("characterCastCancelled", {
    characterId: player.characterId,
    roomName: player.roomName,
  });
}

/** Mid-cast the body faces the aim: the server sets it, so everyone sees the same caster. */
export function faceCastAim(player: Player) {
  if (player.pendingCast) player.direction = getCastFacing(player.state.lastAngle ?? 0);
}

/** Starts a timed spell. Nothing is paid until it lands, so a cancelled cast costs nothing. */
export function startCast(player: Player, abilitySlot: AbilitySlot) {
  const ability = player.getAbilityDetails(abilitySlot);
  const cast = beginCast(
    abilitySlot,
    {
      isCasting: !!player.pendingCast,
      isMoving: !!(player.vx || player.vy),
      canAfford: !!player.canCastSpell(abilitySlot, false),
      roomName: player.roomName ?? undefined,
      castMs: getCastTime(ability, player.stats),
      isCharged: isChargedAbility(ability),
    },
    player.world.now(),
  );
  /* The client rooted itself when it asked, so every refusal answers it or it stays stuck */
  if (!cast?.roomName) return emitCastRefused(player);
  player.pendingCast = cast;
  faceCastAim(player);
  player.world.events.emit("characterCastStarted", {
    characterId: player.characterId,
    roomName: cast.roomName,
    kind: "cast",
    castMs: cast.landsAt - player.world.now(),
    isCharged: cast.isCharged,
  });
}

/**
 * A roll drops whatever the player holds charged, a swing or a cast: it starts again from nothing,
 * still held. Everyone sees the cast's bar start over.
 */
export function dropHeldCharge(player: Player, now: number) {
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
export function cancelCast(player: Player) {
  if (!player.pendingCast) return;
  player.pendingCast = undefined;
  emitCancelled(player);
}

/** Each tick: a stun, death or a room change cancels the cast; otherwise it may land. */
export function updateCast(player: Player) {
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
 * clock. A cast that isn't charged lands on its own, so this leaves it be.
 */
export function releaseCast(player: Player, castAngle?: number, heldMs?: number | null) {
  const cast = player.pendingCast;
  if (!cast?.isCharged) return;
  if (castAngle !== undefined) player.state.lastAngle = castAngle;
  landCast(player, getCastCharge(cast, player.world.now(), heldMs));
}

function landCast(player: Player, charge?: number) {
  const cast = player.pendingCast;
  if (!cast) return;
  player.pendingCast = undefined;
  const { abilitySlot } = cast;
  const castAngle = player.state.lastAngle ?? 0;
  if (!player.doCast({ abilitySlot, castAngle, charge, isLanding: true })) {
    return emitCancelled(player);
  }
  if (!player.roomName) return;
  player.world.events.emit("characterCastLanded", {
    characterId: player.characterId,
    roomName: player.roomName,
    abilitySlot,
    castAngle,
  });
}
