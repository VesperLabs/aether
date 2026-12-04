import type { GameEventBus } from "@/rules/world";
import type { GameIo } from "@/network";

/** Turns NPC comings and goings into the socket messages the clients in that room play back. */
export function subscribeNpcMessages(bus: GameEventBus, io: GameIo) {
  const offs = [
    bus.on("npcRespawned", ({ npcId, roomName, x, y, at }) => {
      io.to(roomName).emit("respawnNpc", { id: npcId, x, y, respawnTime: at });
    }),
    bus.on("npcWentAway", ({ npcId, roomName }) => {
      io.to(roomName).emit("npcAway", { id: npcId });
    }),
    bus.on("npcWarped", ({ npcId, roomName, x, y, at }) => {
      io.to(roomName).emit("warpNpc", { id: npcId, x, y, warpTime: at });
    }),
  ];
  return () => offs.forEach((off) => off());
}
