import type { GameEventBus } from "@/rules/world";
import type { GameIo } from "@/network";

/**
 * Tells everyone in the room where a spell lying in the world was put down, when it is struck
 * flying, and when a bomb goes off.
 */
export function subscribeFuseBombMessages(bus: GameEventBus, io: GameIo) {
  const offPlaced = bus.on("spellPlaced", ({ roomName, ...placed }) => {
    io.to(roomName).emit("spellPlaced", placed);
  });
  const offStruck = bus.on("spellStruck", ({ roomName, ...struck }) => {
    io.to(roomName).emit("spellStruck", struck);
  });
  const offBurst = bus.on("fuseBombBurst", ({ roomName, ...burst }) => {
    io.to(roomName).emit("fuseBombBurst", burst);
  });
  return () => {
    offPlaced();
    offStruck();
    offBurst();
  };
}
