import { getPublicCharacterState, markJumped } from "@/network/sync";
import { findOpenSpot } from "@/rules/movement";
import type { Point, RoomData } from "@/rules/world";
import type { Npc } from "./npc";

/**
 * Puts an NPC at `to`, or the nearest spot its body fits (a big body put in its owner's narrow
 * corridor would wedge again), telling both rooms when it changes room.
 */
export function moveNpc(npc: Npc, room: RoomData, to: Point) {
  const { io } = npc.world;
  const from = npc.room.name;
  npc.room = room;
  npc.roomName = room.name;
  const spot = findOpenSpot(npc.movementMap(), to, npc.bodySize);
  npc.x = spot.x;
  npc.y = spot.y;
  npc.vx = 0;
  npc.vy = 0;
  markJumped(npc);
  if (from === room.name) return;
  io.to(from).emit("npcRemove", npc.id);
  io.to(room.name).emit("npcJoin", getPublicCharacterState(npc));
}
