import type { System } from "@/rules/world";
import type { ServerWorld } from "../server-world";
import { updateCast } from "./casting";
import { updateDoubleStrike } from "./double-strike";

/**
 * Each tick, before characters update: timed casts land or are called off, second swipes swing.
 * Players and NPCs alike.
 */
export const updateActions: System<ServerWorld> = (world) => {
  for (const characters of [world.players, world.npcs]) {
    for (const character of Object.values(characters)) {
      updateCast(character);
      updateDoubleStrike(character);
    }
  }
};
