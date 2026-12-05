import type { ParsedCommand } from "@/network";
import type { CommandContext } from "@/server/net/command-context";
import type { Player } from "@/server/player";
import { isInRoom } from "@/server/player-room";
import {
  attack as attackAction,
  cancelCast,
  castInstantSpell,
  releaseCast,
  startCast as startCastAction,
  type AttackRequest,
  type CastRequest,
} from "@/server/actions";
import { isRollSpell } from "@/rules/movement";
import { grantLungeMove, startRoll } from "./movement";

/* Transport only: find the player, run the shared action, answer the sender. */

/** Only the sender hears it, so a client waiting on a cast it won't get is freed without telling the room. */
function emitCastRefused(ctx: CommandContext, player: Player) {
  ctx.world.io.to(player.socketId).emit("characterCastCancelled", { id: player.socketId });
}

export function attack(
  ctx: CommandContext,
  { count, direction, castAngle, abilitySlot, shotKey, heldMs }: ParsedCommand<"attack"> = {},
) {
  const player = ctx.world.players[ctx.socketId];
  if (!isInRoom(player)) return;
  /* The schema lets these be missing; the action treats a missing value as undefined. */
  const request = { count, direction, castAngle, abilitySlot, heldMs } as AttackRequest;
  const swung = attackAction(player, request);
  /* The shooter's own shot is already flying, so it's told the id and pierce to match */
  if (swung?.shotId && shotKey != null) {
    const { shotId, pierces } = swung;
    ctx.actor.emit("shotFired", { shotKey, shotId, pierces: pierces || undefined });
  }
}

export function castSpell(
  ctx: CommandContext,
  { abilitySlot, castAngle, shotKey }: ParsedCommand<"castSpell"> = {},
) {
  const player = ctx.world.players[ctx.socketId];
  if (!isInRoom(player)) return;
  const slot = abilitySlot ?? undefined;
  /* A roll is movement, not a spell in the world: nothing flies, and stealth holds through it */
  if (isRollSpell(player.getAbilityDetails(slot).spell)) {
    if (!player.canCastSpell(slot)) return;
    return startRoll(ctx, player, castAngle ?? player.state.lastAngle ?? 0);
  }
  const lungeAt = player.state.lungeAt;
  const request = { abilitySlot: slot, castAngle: castAngle ?? undefined } as CastRequest;
  const cast = castInstantSpell(player, request);
  if (!cast) return;
  /* The caster's own shot is already flying, so it's told the id to match */
  if (cast.shotId && shotKey != null) ctx.actor.emit("shotFired", { shotKey, shotId: cast.shotId });
  // A lunge carries the player further than walking; their client moves them through it
  if (player.state.lungeAt !== lungeAt) grantLungeMove(player);
}

export function startCast(ctx: CommandContext, { abilitySlot }: ParsedCommand<"startCast">) {
  const player = ctx.world.players[ctx.socketId];
  if (!player) return;
  /* The client rooted itself when it asked, so every refusal answers it or it stays stuck */
  if (!isInRoom(player) || !startCastAction(player, abilitySlot)) emitCastRefused(ctx, player);
}

export function cancelCastCommand(ctx: CommandContext) {
  const player = ctx.world.players[ctx.socketId];
  if (!player) return;
  /* A client that thinks it is casting when the server has nothing pending still needs freeing */
  if (isInRoom(player) && player.pendingCast) cancelCast(player);
  else emitCastRefused(ctx, player);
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
