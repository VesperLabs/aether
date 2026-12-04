import type { GameEventBus } from "@/rules/world";
import type { LootMessage } from "@/network";
import { findCharacter } from "./find-character";
import { broadcastLootGrabbed } from "./net/room-broadcast";
import type { ServerWorld } from "./server-world";

/** Tells a room who picked loot up, with the grabber's new state (whole for a player's own client). */
export function subscribeLootMessages(bus: GameEventBus, world: ServerWorld) {
  return bus.on("characterLootGrabbed", ({ characterId, roomName, loot }) => {
    const character = findCharacter(world, characterId);
    if (character) broadcastLootGrabbed(world, roomName, character, loot as unknown as LootMessage);
  });
}
