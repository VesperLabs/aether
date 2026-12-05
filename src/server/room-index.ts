import type { Npc } from "./npc";
import type { Player } from "./player";
import type { ServerWorld } from "./server-world";
import { isRoomKeptByParty } from "./npc-party-members";
import { createSpatialHash, groupByRoom, type SpatialHash, type System } from "@/rules/world";

/** Cell size of the per-room lookups: a bit over a melee mob's aggro range. */
const CELL_SIZE = 64;

/** Who is where in one room, rebuilt each tick so NPCs find players and each other quickly. */
export interface RoomIndex {
  players: SpatialHash<Player>;
  npcs: SpatialHash<Npc>;
}

function buildRoomIndexes(world: ServerWorld): Record<string, RoomIndex> {
  const roomNames = Object.keys(world.rooms);
  const players = groupByRoom(world.players, roomNames);
  const npcs = groupByRoom(world.npcs, roomNames, (npc) => !npc.state?.isDead);
  const indexes: Record<string, RoomIndex> = {};
  for (const name of roomNames) {
    indexes[name] = {
      players: createSpatialHash(CELL_SIZE, players[name]),
      npcs: createSpatialHash(CELL_SIZE, npcs[name]),
    };
  }
  return indexes;
}

/** Rebuilds every room's index. Runs after movement, before NPCs decide. */
export const indexRooms: System<ServerWorld> = (world) => {
  world.roomIndexes = buildRoomIndexes(world);
};

/** This tick's index for a room, built on the spot when the loop has not run (tests). */
export function getRoomIndex(world: ServerWorld, roomName: string): RoomIndex {
  return (world.roomIndexes?.[roomName] ?? buildRoomIndexes(world)[roomName]) as RoomIndex;
}

/** How many connections hear a room: its players and anyone observing it. */
export function countRoomClients(world: ServerWorld, roomName: string) {
  return world.io.sockets.adapter.rooms.get(roomName)?.size ?? 0;
}

/**
 * Whether this room's NPCs act: someone is there to see them, or a party adventurer is, which keeps
 * its room going as the player it stands in for would. Free adventurers don't: they roam everywhere.
 */
export function isRoomWatched(world: ServerWorld, roomName: string) {
  return (
    getRoomIndex(world, roomName).players.size > 0 ||
    countRoomClients(world, roomName) > 0 ||
    isRoomKeptByParty(world, roomName)
  );
}
