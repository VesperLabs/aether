import type { ServerWorld } from "../../server-world";
import type { Player } from "../../player";
import { decodeWireDirection } from "@/network/sync";
import type { ParsedCommand } from "@/network";
import { isThrowable } from "@/rules/capture";
import type { CommandContext } from "@/server/net/command-context";
import { findNearbyNpc } from "@/server/net/nearby-keeper";
import {
  KNOCKBACK_DISTANCE,
  LUNGE_DISTANCE,
  DODGE_DISTANCE,
  checkMove,
  clampRewind,
  grantMoveBudget,
  isDodging,
  isLunging,
  startMoveTrack,
  type MoveTrack,
} from "@/rules/movement";
import { isInRoom } from "@/server/player-room";
import {
  dropHeldCharge,
  enterDoor as enterDoorAction,
  faceCastAim,
  moveCharacterToRoom,
  respawn as respawnAction,
} from "@/server/actions";
import { isCastRooted } from "@/rules/combat";
import type { GameEventBus } from "@/rules/world";

/** The last accepted position of each player. Server moves (doors, respawn) restart it. */
const moveTracks = new WeakMap<Player, MoveTrack>();

export function playerInput(ctx: CommandContext, input: ParsedCommand<"playerInput">) {
  const { world, socketId } = ctx;
  if (!world.players) return;
  const { x, y, vx, vy, d, direction, roomName } = input;
  const player = world.players[socketId];
  if (!isInRoom(player)) return;
  if (player.state.isDead) return;
  if (player?.hasBuff("stun")) {
    player.vx = 0;
    player.vy = 0;
    return;
  }
  const effectiveRoom = roomName ?? player.roomName;
  if (player.roomName !== effectiveRoom) return; // player is changing room
  /* Rooted mid-cast: a step sent now is put back where the server holds the caster */
  /* A roll or a lunge cut in mid-cast still carries them (instant spells cut in) */
  const isRolling = isDodging(player.state, world.now()) || isLunging(player.state, world.now());
  if (isCastRooted(player.pendingCast, isRolling) && (x !== player.x || y !== player.y)) {
    player.vx = 0;
    player.vy = 0;
    ctx.actor.emit("positionCorrection", { x: player.x, y: player.y });
    return;
  }
  const room = player.room;
  if (room) {
    grantLungeMove(player);
    const now = world.now();
    const walkSpeed = player.stats?.walkSpeed ?? 100;
    let track = moveTracks.get(player);
    /* The server moved the player itself (door, respawn, spawn): trust that spot and start over. */
    if (
      !track ||
      track.roomName !== player.roomName ||
      track.x !== player.x ||
      track.y !== player.y
    ) {
      track = startMoveTrack(player.roomName, player.x, player.y, now, walkSpeed);
    }
    const result = checkMove(track, { x, y }, now, {
      grid: room.map.grid,
      bounds: { width: room.map.widthInPixels, height: room.map.heightInPixels },
      walkSpeed,
      bodySize: player.bodySize,
    });
    moveTracks.set(player, result.track);
    if (!result.ok) {
      player.vx = 0;
      player.vy = 0;
      ctx.actor.emit("positionCorrection", { x: player.x, y: player.y });
      return;
    }
  }
  player.x = x;
  player.y = y;
  player.vx = vx;
  player.vy = vy;
  player.direction =
    typeof d === "number"
      ? decodeWireDirection(d, player.direction)
      : (direction ?? player.direction);
  faceCastAim(player);
}

/** Remembers how far behind this player sees others, so their hits can be judged by it. */
export function reportLag(ctx: CommandContext, { ms }: ParsedCommand<"reportLag">) {
  const player = ctx.world.players[ctx.socketId];
  if (player) player.viewLagMs = clampRewind(ms);
}

export function changeDirection(
  ctx: CommandContext,
  { direction, lastAngle }: ParsedCommand<"changeDirection">,
) {
  const { world, socketId } = ctx;
  const player = world.players[socketId];
  if (direction) player.direction = direction;
  if (typeof lastAngle === "number") player.state.lastAngle = lastAngle;
  faceCastAim(player);
}

/** Tells a shoved player's client to play it, and lets them move its length on top of walking. */
export function subscribeKnockbackMessages(bus: GameEventBus, world: ServerWorld) {
  return bus.on("playerKnockedBack", ({ socketId, angle }) => {
    const player = world.players[socketId];
    if (!player) return;
    const track = moveTracks.get(player);
    if (track) moveTracks.set(player, grantMoveBudget(track, KNOCKBACK_DISTANCE));
    world.io.to(socketId).emit("knockedBack", { angle });
  });
}

/** Teleports (doors, respawns) wipe a character's recent positions, so no hit rewinds across them. */
function forgetPoses(world: ServerWorld, id: string) {
  for (const room of Object.values(world.rooms)) room.poseHistory.forget(id);
}

/**
 * Respawned npcs jump home, owned ones left behind jump to their owner, and characters moved
 * through doors or respawned land elsewhere: forget where they stood.
 */
export function subscribePoseForgetting(bus: GameEventBus, world: ServerWorld) {
  const offs = [
    bus.on("npcRespawned", ({ npcId }) => forgetPoses(world, npcId)),
    bus.on("npcWarped", ({ npcId }) => forgetPoses(world, npcId)),
    bus.on("characterMovedRoom", ({ characterId }) => forgetPoses(world, characterId)),
  ];
  return () => offs.forEach((off) => off());
}

/** The lunge each player was last granted its move for, so each is granted once. */
const grantedLunges = new WeakMap<Player, number>();

/**
 * Lets a player who just started a lunge move its length on top of their walking budget, once per
 * lunge: one cast instantly, or one landing from a charged cast (checked on their next step).
 */
export function grantLungeMove(player: Player) {
  const at = player.state.lungeAt;
  if (at === undefined || grantedLunges.get(player) === at) return;
  grantedLunges.set(player, at);
  const track = moveTracks.get(player);
  if (track) moveTracks.set(player, grantMoveBudget(track, LUNGE_DISTANCE));
}

/**
 * Starts a roll the player just cast (the dodge spell, see `castSpell`): they step back along
 * `angle`, any held charge starts over, and hits miss them for a moment from when they saw it.
 */
export function startRoll(ctx: CommandContext, player: Player, angle: number) {
  const now = ctx.world.now();
  player.state.lastDodge = now;
  dropHeldCharge(player, now);
  /* Backdated by how far behind they see others: they rolled against a windup that already lay
   * that far in the server's past */
  player.state.dodgeSeenAt = now - (player.viewLagMs ?? 0);
  player.state.lastAngle = angle;
  const track = moveTracks.get(player);
  if (track) moveTracks.set(player, grantMoveBudget(track, DODGE_DISTANCE));
  ctx.actor
    .toOthers(player.roomName ?? "")
    .emit("playerDodge", { socketId: ctx.socketId ?? "", angle });
}

export function updateState(ctx: CommandContext, state: ParsedCommand<"updateState">) {
  const { world, socketId } = ctx;
  const player = world?.players?.[socketId];
  if (!player) return;
  /* Only the flags the client owns. The schema already drops anything else. */
  if (typeof state.isAiming === "boolean") player.state.isAiming = state.isAiming;
  /* Mid-cast a weapon can't be charged too: one action at a time (`isBusy`) */
  if (
    typeof state.isHoldingAttack === "boolean" &&
    !(state.isHoldingAttack && player.pendingCast)
  ) {
    /* A fresh press starts the charge the release will be timed against */
    if (state.isHoldingAttack && !player.state.isHoldingAttack) {
      player.state.chargeStartedAt = world.now();
    }
    player.state.isHoldingAttack = state.isHoldingAttack;
  }
  if (state.aimingBall !== undefined) {
    player.state.aimingBall = isThrowable(state.aimingBall ?? undefined) ? state.aimingBall : null;
  }
}

export function enterDoor(ctx: CommandContext, doorName: ParsedCommand<"enterDoor">) {
  const player = ctx.world.players[ctx.socketId];
  if (player) enterDoorAction(player, doorName);
}

/** Moves a player to a spot in any room, as a door does, and tells both rooms. */
export function teleportPlayer(ctx: CommandContext, destMap: string, to: { x: number; y: number }) {
  const player = ctx.world.players[ctx.socketId];
  if (player) moveCharacterToRoom(player, destMap, to);
}

export function respawn(ctx: CommandContext) {
  const player = ctx.world.players[ctx.socketId];
  if (player) respawnAction(player);
}

export function setSpawn(ctx: CommandContext, _spawn: ParsedCommand<"setSpawn">) {
  const { world, actor, socketId } = ctx;
  const player: Player = world.players[socketId];
  /* The client's coordinates are ignored: the spawn is the home of the keeper being talked to. */
  const keeper = findNearbyNpc(world, socketId, player?.state?.targetNpcId);
  const home = keeper?.services?.home;
  if (!keeper || typeof home?.x !== "number" || typeof home?.y !== "number") return;
  const spawn = { x: home.x, y: home.y, roomName: player.roomName } as SpawnPoint;
  player.spawn = spawn;
  world.db.updateUserMapDetails({
    email: player.email,
    isDemoAccount: player.isDemoAccount,
    spawn,
  });
  return actor.emit("message", {
    type: "system",
    message: "You have changed your spawn point.",
  });
}
