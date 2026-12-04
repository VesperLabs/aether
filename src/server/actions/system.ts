import type { System } from "@/rules/world";
import type { ServerWorld } from "../server-world";
import { updateCast } from "./casting";
import { updateDoubleStrike } from "./double-strike";

/** Each tick, before characters update: timed casts land or are called off, second swipes swing. */
export const updateActions: System<ServerWorld> = (world) => {
  for (const player of Object.values(world.players)) {
    updateCast(player);
    updateDoubleStrike(player);
  }
};
