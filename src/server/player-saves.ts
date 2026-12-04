import type { GameEventBus } from "@/rules/world";
import type { ServerWorld } from "./server-world";

/**
 * Saves a player whenever what they carry changes. Actions only emit; NPCs carry nothing that is
 * saved, so their changes pass by.
 */
export function subscribePlayerSaves(bus: GameEventBus, world: ServerWorld) {
  const save = ({ characterId }: { characterId: string }) => {
    const player = world.players[characterId];
    if (player) world.db.updateUser(player);
  };
  const offs = [bus.on("characterInventoryChanged", save), bus.on("characterGoldChanged", save)];
  return () => offs.forEach((off) => off());
}
