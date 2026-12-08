import type { Npc } from "./npc";
import { updateActions } from "./actions";
import type { ServerWorld } from "./server-world";
import {
  MAX_PUSH_SPEED,
  getSeparationPush,
  separationRadius,
  moveBodyThroughMap,
  nudgeBodyThroughMap,
  GROUND,
  ICE,
  isOnIce,
  slideVelocity,
  terrainSpeedScale,
} from "@/rules/movement";
import { groupByRoom, type Frame, type System } from "@/rules/world";
import { encodeRoomPoses, takeChangedStatuses } from "@/network";
import { getBuffRoomState } from "@/server/net/room-sync";
import { updateRoomLoot } from "./loot-adapter";
import { expireSpells } from "./spell-adapter";
import { countRoomClients, getRoomIndex, indexRooms } from "./room-index";
import { keepOwnedNear } from "./owned-npcs";
import { loseDeadPets } from "./pets";
import { callSummons } from "./npc-summons";
import { endTickTimer, startTickTimer } from "./tick-health";
import { announceSeason } from "./season-announce";
import { announceWeather } from "./weather-announce";
import { syncAwayPartyMembers } from "./party-away";
import { keepActorsToTheirTimes } from "./npc-away";

/** A long stall (debugger, GC) must not teleport things across the map. */
const MAX_STEP_MS = 100;

/** How each NPC is actually moving, which on ice lags behind the velocity it wants. */
const slides = new WeakMap<object, { x: number; y: number }>();

/**
 * Moves NPCs along their velocity, stopped by the walls and the map edge. On ice they carry on
 * the way they were going, turning and stopping slowly (fliers don't touch it).
 */
const moveNpcs: System<ServerWorld> = (world, { delta }) => {
  const seconds = Math.min(delta, MAX_STEP_MS) / 1000;
  for (const npc of Object.values(world.npcs)) {
    if (!npc.room || npc.state?.isDead) {
      slides.delete(npc);
      continue;
    }
    const { grid } = npc.room.map;
    /* Wading slows it the same way it slows players */
    const slowed = seconds * terrainSpeedScale(grid, npc, npc.habitat);
    const surface = npc.habitat !== "air" && isOnIce(grid, npc.x, npc.y) ? ICE : GROUND;
    const desired = { x: npc.vx ?? 0, y: npc.vy ?? 0 };
    const slide = slideVelocity(
      slides.get(npc) ?? desired,
      desired,
      seconds,
      surface,
      npc.stats.walkSpeed,
    );
    slides.set(npc, slide);
    const body = { x: npc.x, y: npc.y, vx: slide.x, vy: slide.y };
    moveBodyThroughMap(npc.movementMap(), body, slowed, npc.bodySize);
    npc.x = body.x;
    npc.y = body.y;
  }
};

/** A character as separation sees it: where it is and how far it keeps others off. */
const toSeparating = (c: { id: string; x: number; y: number; bodySize: number }) => ({
  id: c.id,
  x: c.x,
  y: c.y,
  radius: separationRadius(c.bodySize),
});

/** Whether either of two NPCs is locked on to the other. */
const areFighting = (a: Npc, b: Npc) =>
  a.state.lockedPlayerId === b.id || b.state.lockedPlayerId === a.id;

/** How far around an NPC to look for bodies it overlaps: two body radii, with room to spare. */
const SEPARATION_RANGE = 24;

/**
 * Eases overlapping NPCs apart, and out from under players. Players are never pushed: the client
 * owns their movement. Two NPCs fighting each other aren't either, or every step in to swing would
 * be pushed back out (a stutter); they close in as on a player.
 */
const separateNpcs: System<ServerWorld> = (world, { delta }) => {
  const maxPush = (MAX_PUSH_SPEED * Math.min(delta, MAX_STEP_MS)) / 1000;
  for (const npc of Object.values(world.npcs)) {
    if (!npc.room || npc.state?.isDead) continue;
    const index = getRoomIndex(world, npc.room.name);
    /* A big body reaches further, so it looks further */
    const range = Math.max(SEPARATION_RANGE, separationRadius(npc.bodySize) * 3);
    const npcs = index.npcs
      .near(npc, range)
      .filter((other) => !areFighting(npc, other))
      .map(toSeparating);
    const players = index.players
      .near(npc, range)
      .map((player) => ({ ...toSeparating(player), isFixed: true }));
    const push = getSeparationPush(toSeparating(npc), [...npcs, ...players], undefined, maxPush);
    if (push.x || push.y) nudgeBodyThroughMap(npc.movementMap(), npc, push, npc.bodySize);
  }
};

/** Flies spells along their velocity: through walls, or banking off them (`ricochet`). */
const moveSpells: System<ServerWorld> = (world, { delta }) => {
  const seconds = Math.min(delta, MAX_STEP_MS) / 1000;
  for (const spell of Object.values(world.spells)) {
    if (spell.stickToCaster || spell.state.isExpired) continue;
    spell.fly(seconds);
  }
};

/** Runs the per-tick logic of every player, NPC and spell (AI, regen, buffs, collisions). */
const updateEntities: System<ServerWorld> = (world, { time, delta, now }) => {
  for (const player of Object.values(world.players)) player.update?.(time, delta);
  /* Away NPCs wait out of the world; `keepActorsToTheirTimes` brings them back */
  for (const npc of Object.values(world.npcs))
    if (!npc.state.isAway) npc.update?.(time, delta, now);
  for (const spell of Object.values(world.spells)) spell.update();
};

/** Each room's characters as their own small player and npc maps, built in one pass over everyone. */
function charactersByRoom(world: ServerWorld) {
  const rooms: Record<string, Pick<ServerWorld, "players" | "npcs">> = {};
  const roomOf = (name: string) => (rooms[name] ??= { players: {}, npcs: {} });
  for (const [id, player] of Object.entries(world.players)) {
    const name = player?.room?.name;
    if (name) roomOf(name).players[id] = player;
  }
  for (const [id, npc] of Object.entries(world.npcs)) {
    const name = npc?.room?.name;
    if (name) roomOf(name).npcs[id] = npc;
  }
  return rooms;
}

const hasBuffChanges = (characters: Pick<ServerWorld, "players" | "npcs">) =>
  Object.values(characters.players).some((c) => c.state?.hasBuffChanges) ||
  Object.values(characters.npcs).some((c) => c.state?.hasBuffChanges);

const NO_CHARACTERS: Pick<ServerWorld, "players" | "npcs"> = { players: {}, npcs: {} };

/** Loot, finished spells, and sending each room's poses and changed statuses to the clients in it. */
const updateRooms: System<ServerWorld> = (world: ServerWorld, { now }: Frame) => {
  const { io } = world;
  /* One pass over everyone, not one per room: each room then only looks at its own characters */
  const byRoom = charactersByRoom(world);
  for (const room of Object.values(world.rooms)) {
    /* Simulate first so what is sent matches what clients see on the next frame (loot expiry, spawns). */
    updateRoomLoot(world, room);
    expireSpells(world, room);

    if (countRoomClients(world, room.name) === 0) {
      /* Whoever joins next gets everything in heroInit, so start the statuses over. */
      room.sentStatuses.clear();
      continue;
    }

    const characters = byRoom[room.name] ?? NO_CHARACTERS;
    if (hasBuffChanges(characters))
      io.to(room.name).emit("buffUpdate", getBuffRoomState(characters, room.name));

    io.to(room.name).emit("poses", encodeRoomPoses(characters, room.name, now));
    const statuses = takeChangedStatuses(characters, room.name, room.sentStatuses);
    if (statuses) io.to(room.name).emit("statuses", statuses);
  }
};

/** Remembers where every character stood this tick, for judging later hits by what attackers saw. */
const recordPoses: System<ServerWorld> = (world) => {
  const now = world.now();
  const roomNames = Object.keys(world.rooms);
  const players = groupByRoom(world.players, roomNames);
  const npcs = groupByRoom(world.npcs, roomNames);
  for (const room of Object.values(world.rooms)) {
    /* Only players' hits are rewound, so a room without any keeps an empty frame: cheap, and no
     * hit can blend positions across the gap once someone arrives */
    if (players[room.name].length === 0) {
      room.poseHistory.record(now, []);
      continue;
    }
    room.poseHistory.record(now, [...players[room.name], ...npcs[room.name]]);
  }
};

/** The systems the server runs every tick, in order. */
export const serverSystems: Array<System<ServerWorld>> = [
  startTickTimer,
  moveNpcs,
  moveSpells,
  keepOwnedNear,
  loseDeadPets,
  callSummons,
  indexRooms,
  separateNpcs,
  keepActorsToTheirTimes,
  updateActions,
  updateEntities,
  recordPoses,
  updateRooms,
  syncAwayPartyMembers,
  announceSeason,
  announceWeather,
  endTickTimer,
];
