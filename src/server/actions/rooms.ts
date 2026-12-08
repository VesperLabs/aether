import { markJumped } from "@/network/sync";
import { doorArrival, isWithinDoorRange } from "@/rules/movement";
import { PLAYER_DEFAULT_SPAWN } from "../auth/character-defaults";
import type { ServerCharacter } from "../character";
import type { Npc } from "../npc";
import { leaveFights } from "../lose-track";
import { moveNpc } from "../npc-room";
import { bringOwned } from "../owned-npcs";
import type { Player } from "../player";
import { addPlayerToRoom, removePlayerFromRoom } from "../player-room";

/**
 * Moves a player or an NPC to a spot in any room, as a door does: out of the old room, into the
 * new one, a player's companions along with them. The rooms hear through `characterMovedRoom`
 * (and an NPC's screens through `npcRemove`/`npcJoin`).
 */
export function moveCharacterToRoom(
  character: ServerCharacter,
  toRoom: string,
  { x, y }: { x: number; y: number },
  { isRespawn = false } = {},
) {
  const { world } = character;
  const room = world.rooms[toRoom];
  if (!character.room || !room) return false;
  const fromRoom = character.room.name;
  if (!isRespawn) leaveFights(character);
  const id = character.characterId;
  if (character.kind === "player") {
    const player = character as Player;
    if (fromRoom !== toRoom || isRespawn) {
      removePlayerFromRoom(world, id);
      addPlayerToRoom(world, id, room);
    }
    player.x = x;
    player.y = y;
    markJumped(player);
    bringOwned(world, player);
  } else {
    moveNpc(character as Npc, room, { x, y });
  }
  world.events.emit("characterMovedRoom", { characterId: id, fromRoom, toRoom, isRespawn });
  return true;
}

/** Walks a character through a door it stands next to, out the matching door on the far side. */
export function enterDoor(character: ServerCharacter, doorName: string) {
  const { world } = character;
  if (!character.room || character.state.isDead) return false;
  const prev = world.doors?.[character.room.name]?.[doorName];
  if (!prev?.destMap || !prev.destDoor) return false;
  if (!isWithinDoorRange(character, prev)) return false;
  const next = world.doors?.[prev.destMap]?.[prev.destDoor];
  if (!next) return false;
  return moveCharacterToRoom(character, prev.destMap, doorArrival(character, prev, next));
}

/** Brings a dead player back, whole, at their spawn point. */
export function respawn(player: Player) {
  if (!player.room || !player.state.isDead) return false;
  const { roomName, x, y } = player.spawn ?? PLAYER_DEFAULT_SPAWN;
  player.state.isDead = false;
  player.fillHpMp();
  return moveCharacterToRoom(player, roomName, { x, y }, { isRespawn: true });
}
