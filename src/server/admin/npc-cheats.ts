import { actors, findItemKey, getBody, isActorId } from "@/content";
import { EMPTY_HAND, SPAWN_SIDES } from "@/network";
import { getPublicCharacterState } from "@/network/sync";
import { isFollower, isPet, makeOwned, removeNpc } from "@/server/owned-npcs";
import { canKeepPet, keepPet, PETS_FULL } from "@/server/pets";
import { findCharacter } from "@/server/find-character";
import { spawnNpc } from "@/server/game-world";
import type { Npc } from "@/server/npc";
import type { PlayerInRoom } from "@/server/player-room";
import type { ServerWorld } from "@/server/server-world";
import { parseInteger, subcommands, type Cheat } from "./cheat";

/*
 * `/npc` cheats: place NPCs, wild or yours. A *follower* (`spawn ... follower`) is temporary: it
 * follows and fights for you, isn't saved, and `clear` removes it. A *pet* (`spawn ... pet`) is
 * kept as a ball's catch is: it goes in your pet slots and is saved (`server/pets`).
 */

const MAX_SPAWNS = 20;
/** How far from the player, in pixels, spawned NPCs appear. */
const SPAWN_DISTANCE = 48;

const SPAWN_USAGE =
  "Usage: /npc spawn <actor> [wild|follower|pet] [count] [right hand] [left hand]";
/** What a spawn can be handed: anything held. */
const HELD_TYPES = ["weapon", "bow", "crossbow", "shield"];
const HANDS = ["handRight", "handLeft"] as const;

/** Places one actor and shows it to the room, marked as this player's spawn. */
function place(
  world: ServerWorld,
  player: PlayerInRoom,
  actor: string,
  { x, y }: { x: number; y: number },
  equipment: Record<string, string>,
) {
  const npc = spawnNpc(world, player.room, {
    name: actor,
    x,
    y,
    equipment,
    properties: [
      { name: "isCheatSpawned", value: true },
      { name: "spawnedBy", value: player.socketId },
    ],
  });
  if (!npc) return;
  world.io.to(player.roomName).emit("npcJoin", getPublicCharacterState(npc));
  return npc;
}

/**
 * A pet for `player`, kept as a ball's catch is: owned before the room hears of it, out at their
 * feet in the active slot, or straight into a store (the room never sees it).
 */
function placePet(
  world: ServerWorld,
  player: PlayerInRoom,
  actor: string,
  equipment: Record<string, string>,
) {
  const npc = spawnNpc(world, player.room, { name: actor, x: player.x, y: player.y, equipment });
  if (!npc) return;
  makeOwned(npc, player);
  if (keepPet(player, npc))
    world.io.to(player.roomName).emit("npcJoin", getPublicCharacterState(npc));
  return npc;
}

/**
 * `/npc spawn <actor> [wild|follower|pet] [count] [right hand] [left hand]`: any actor, a crab or
 * a shopkeeper alike. `follower` makes them your followers, `pet` your pets, saved in your slots
 * (as many as there are free); the count defaults to 1. Weapons, shields or
 * bows go in the hands over the actor's own; `none` leaves a hand as it is. Slots left off take
 * their defaults.
 */
const spawn: Cheat = (ctx, player, [actor, side = "wild", countArg = "1", ...hands], reply) => {
  if (!actor || !isActorId(actor)) return reply.error(SPAWN_USAGE);
  if (!(SPAWN_SIDES as readonly string[]).includes(side.toLowerCase())) {
    return reply.error(SPAWN_USAGE);
  }
  const kind = side.toLowerCase();
  const isFollower = kind === "follower";
  const count = parseInteger(countArg);
  if (count === undefined || hands.length > HANDS.length) return reply.error(SPAWN_USAGE);
  const equipment: Record<string, string> = {};
  for (const [i, name] of hands.entries()) {
    if (name.toLowerCase() === EMPTY_HAND) continue;
    const item = findItemKey(name);
    if (!item || !HELD_TYPES.includes(item.type)) {
      return reply.error(`${name} is not a weapon, shield or bow. ${SPAWN_USAGE}`);
    }
    equipment[HANDS[i]] = item.key;
  }
  if (count < 1 || count > MAX_SPAWNS) {
    return reply.error(`Spawn between 1 and ${MAX_SPAWNS} at a time.`);
  }
  if (kind === "pet") {
    let kept = 0;
    while (kept < count && canKeepPet(player) && placePet(ctx.world, player, actor, equipment))
      kept++;
    if (!kept) return reply.error(PETS_FULL);
    reply.info(`Spawned ${kept} ${actor} as your pet${kept === 1 ? "" : "s"}.`);
    if (kept < count) reply.info(PETS_FULL);
    return;
  }
  const spawned: Npc[] = [];
  for (let i = 0; i < count; i++) {
    /* Spread them in a ring so they don't stack on one spot */
    const angle = (i / count) * Math.PI * 2;
    const x = player.x + Math.cos(angle) * SPAWN_DISTANCE;
    const y = player.y + Math.sin(angle) * SPAWN_DISTANCE;
    const npc = place(ctx.world, player, actor, { x, y }, equipment);
    if (npc) spawned.push(npc);
  }
  if (isFollower) for (const npc of spawned) makeOwned(npc, player);
  reply.info(`Spawned ${count} ${actor}${isFollower ? " as your followers" : ""}.`);
  const body = getBody(actors[actor].profile.race);
  const handless = HANDS.filter((hand) => equipment[hand] && !body[hand]);
  if (handless.length > 0) {
    reply.info(
      `${actor} has no ${handless.map((hand) => (hand === "handLeft" ? "left" : "right")).join(" or ")} hand, so it can't use what it holds there. Place it in the Sprites page's body window.`,
    );
  }
};

/** Everything a player spawned or owns, anywhere in the world. */
function yours(world: ServerWorld, player: PlayerInRoom) {
  return Object.values(world.npcs).filter(
    (npc) => npc.state.spawnedBy === player.socketId || npc.state.ownerId === player.socketId,
  );
}

/** One line about an NPC: who it is, what it is to you, and what it is doing right now. */
function describe(world: ServerWorld, npc: Npc) {
  const name = npc.profile?.userName ?? npc.name;
  const side = isPet(npc) ? "pet" : isFollower(npc) ? "follower" : npc.talks ? "peaceful" : "wild";
  const target = findCharacter(world, npc.state.lockedPlayerId);
  const doing = npc.state.isDead
    ? "dead"
    : `${npc.state.behavior ?? "idle"}${target ? ` ${target.profile?.userName ?? target.id}` : ""}`;
  const optIns = (["grow", "loot", "trade", "travel"] as const).filter((id) => npc.behaviors?.[id]);
  const level = `lvl ${npc.stats.level}`;
  const carrying = optIns.includes("loot")
    ? `, ${npc.inventory.filter(Boolean).length} items, ${npc.gold || 0}g`
    : "";
  const extras = optIns.length ? ` [${optIns.join(" ")}]` : "";
  const status = `${side}, ${level}, ${npc.stats.hp}/${npc.stats.maxHp} hp${carrying}, ${npc.room.name}`;
  return `${name}${extras} (${status}): ${doing}`;
}

/** `/npc list`: what you spawned, your pets and followers, and what each is doing. */
const list: Cheat = (ctx, player, _args, reply) => {
  const npcs = yours(ctx.world, player);
  if (npcs.length === 0) return reply.info("You have no spawned NPCs, pets or followers.");
  reply.info(npcs.map((npc) => describe(ctx.world, npc)).join("\n"));
};

/** `/npc clear`: removes what you spawned and your followers. Pets stay (`/pet away`). */
const clear: Cheat = (ctx, player, _args, reply) => {
  const npcs = yours(ctx.world, player).filter((npc) => !isPet(npc));
  for (const npc of npcs) removeNpc(npc);
  reply.info(`Removed ${npcs.length} NPC${npcs.length === 1 ? "" : "s"}.`);
};

/** `/npc <spawn|list|clear> ...`: place NPCs, wild or yours, and see what they're up to. */
export const NPC_CHEATS: Record<string, Cheat> = {
  npc: subcommands("npc", { spawn, list, clear }),
};
