import type { ParsedCommand } from "@/network";
import type { PlayerAttackRequest, PlayerCastRequest } from "@/server/player";
import type { CommandContext } from "@/server/net/command-context";
import { isInRoom } from "@/server/player-room";
import {
  cancelCast,
  dropHeldCharge,
  emitCastRefused,
  hasCastTime,
  releaseCast,
  startCast as beginCast,
} from "@/server/player-cast";
import { queueDoubleStrike } from "@/server/player-double-strike";
import { isRollSpell } from "@/rules/movement";
import { grantLungeMove, startRoll } from "./movement";

export function attack(
  ctx: CommandContext,
  { count, direction, castAngle, abilitySlot, shotKey, heldMs }: ParsedCommand<"attack"> = {},
) {
  const { world, actor, socketId } = ctx;
  const player = world.players[socketId];
  if (!isInRoom(player)) return;

  cancelCast(player);

  // attack-spells like flame-slash also respect the spell-cooldown...
  if (abilitySlot && !player.canCastSpell(abilitySlot)) return;

  /* The schema lets these be missing; the player treats a missing value as undefined. */
  /* Only a swing that happened is shown to others, or spamming attack would spam the animation */
  const request = { count, direction, castAngle, abilitySlot, heldMs } as PlayerAttackRequest;
  const swung = player.doAttack(request);
  if (!swung) return;
  queueDoubleStrike(player, request);

  /* Others draw the shot with its id and pierce; the shooter's own is already flying, so it's told */
  const { pierces, shotId } = swung;
  world.events.emit("characterAttacked", {
    characterId: player.characterId,
    roomName: player.roomName,
    count: count ?? 1,
    direction: direction ?? undefined,
    castAngle: castAngle ?? undefined,
    abilitySlot: abilitySlot ?? undefined,
    shotId,
    pierces,
  });
  if (shotId && shotKey != null)
    actor.emit("shotFired", { shotKey, shotId, pierces: pierces || undefined });
}

export function castSpell(
  ctx: CommandContext,
  { abilitySlot, castAngle }: ParsedCommand<"castSpell"> = {},
) {
  const { world, socketId } = ctx;
  const player = world.players[socketId];
  if (!isInRoom(player)) return;
  /* Timed spells only fire through startCast. Instant ones cut in, even mid-cast: they drop a
   * held charge, which starts over, but leave the cast going */
  if (hasCastTime(player, abilitySlot ?? undefined)) return;
  /* A roll is movement, not a spell in the world: nothing flies, and stealth holds through it */
  if (isRollSpell(player.getAbilityDetails(abilitySlot ?? undefined).spell)) {
    if (!player.canCastSpell(abilitySlot ?? undefined)) return;
    return startRoll(ctx, player, castAngle ?? player.state.lastAngle ?? 0);
  }
  const lungeAt = player.state.lungeAt;
  if (!player.doCast({ abilitySlot, castAngle } as PlayerCastRequest)) return;
  if (player.pendingCast) dropHeldCharge(player, world.now());
  // A lunge carries the player further than walking; their client moves them through it
  if (player.state.lungeAt !== lungeAt) grantLungeMove(player);
  world.events.emit("characterCast", {
    characterId: player.characterId,
    roomName: player.roomName,
    abilitySlot: abilitySlot ?? 0,
    castAngle: castAngle ?? 0,
  });
}

export function startCast(ctx: CommandContext, { abilitySlot }: ParsedCommand<"startCast">) {
  const player = ctx.world.players[ctx.socketId];
  if (!player) return;
  if (isInRoom(player)) beginCast(player, abilitySlot);
  else emitCastRefused(player);
}

export function cancelCastCommand(ctx: CommandContext) {
  const player = ctx.world.players[ctx.socketId];
  if (!player) return;
  /* A client that thinks it is casting when the server has nothing pending still needs freeing */
  if (isInRoom(player) && player.pendingCast) cancelCast(player);
  else emitCastRefused(player);
}

/** Lets go of a charged spell: it fires at the aim sent, as full as the client held it (capped). */
export function releaseCastCommand(
  ctx: CommandContext,
  { castAngle, heldMs }: ParsedCommand<"releaseCast">,
) {
  const player = ctx.world.players[ctx.socketId];
  if (!isInRoom(player)) return;
  releaseCast(player, castAngle, heldMs);
}
