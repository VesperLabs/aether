import type { GameEventBus } from "@/rules/world";
import type { LootMessage } from "@/network";
import { findCharacter } from "./find-character";
import { broadcastLootGrabbed, broadcastPlayerUpdate } from "./net/room-broadcast";
import type { ServerWorld } from "./server-world";

/** Tells a room who picked loot up, with the grabber's new state (whole for a player's own client). */
export function subscribeLootMessages(bus: GameEventBus, world: ServerWorld) {
  const offGold = subscribeGoldFound(bus, world);
  const offGrab = bus.on("characterLootGrabbed", ({ characterId, roomName, loot }) => {
    const character = findCharacter(world, characterId);
    if (character) broadcastLootGrabbed(world, roomName, character, loot as unknown as LootMessage);
  });
  return () => {
    offGold();
    offGrab();
  };
}

/**
 * Tells a player the gold they found, picked up by them or shared by their party (by a companion
 * too), and sends their new purse.
 */
function subscribeGoldFound(bus: GameEventBus, world: ServerWorld) {
  return bus.on("characterGoldFound", ({ characterId, amount, announce }) => {
    const player = world.players[characterId];
    if (!player) return;
    broadcastPlayerUpdate(world, player);
    if (!announce) return;
    world.io.to(characterId).emit("message", {
      type: "reward",
      message: `Found ${amount} gold`,
      links: [],
    });
  });
}
