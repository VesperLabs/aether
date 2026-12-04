import { goldDroppedOnDeath } from "@/rules/combat";
import { goldItem } from "@/rules/loot";
import type { ServerCharacter } from "./character";
import { spawnLoot } from "./loot-adapter";

/** As someone dies: a share of their gold spills where they fell, for anyone to pick up. */
export function dropDeathGold(character: ServerCharacter) {
  const amount = goldDroppedOnDeath(character.gold);
  if (!amount || !character.roomName) return;
  character.gold -= amount;
  const isPlayer = character.kind === "player";
  spawnLoot(character.world, character.roomName, {
    x: character.x,
    y: character.y,
    item: goldItem(amount),
    playerId: isPlayer ? character.characterId : undefined,
    npcId: isPlayer ? undefined : character.id,
  });
  character.world.events.emit("characterGoldChanged", { characterId: character.characterId });
}
