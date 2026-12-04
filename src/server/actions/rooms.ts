import { doorArrival, isWithinDoorRange } from "@/rules/movement";
import { PLAYER_DEFAULT_SPAWN } from "../auth/character-defaults";
import { bringOwned } from "../owned-npcs";
import type { Player } from "../player";
import { addPlayerToRoom, removePlayerFromRoom } from "../player-room";

/**
 * Moves a character to a spot in any room, as a door does: out of the old room's index, into the
 * new one's, its companions along with it. The room hears through `characterMovedRoom`.
 * Players only for now; NPCs that travel come with the `travel` behavior.
 */
export function moveCharacterToRoom(
  player: Player,
  toRoom: string,
  { x, y }: { x: number; y: number },
  { isRespawn = false } = {},
) {
  const { world } = player;
  const room = world.rooms[toRoom];
  if (!player.room || !room) return false;
  const fromRoom = player.room.name;
  const id = player.characterId;
  if (fromRoom !== toRoom || isRespawn) {
    removePlayerFromRoom(world, id);
    addPlayerToRoom(world, id, room);
  }
  player.x = x;
  player.y = y;
  bringOwned(world, player);
  world.events.emit("characterMovedRoom", { characterId: id, fromRoom, toRoom, isRespawn });
  return true;
}

/** Walks a character through a door it stands next to, out the matching door on the far side. */
export function enterDoor(player: Player, doorName: string) {
  const { world } = player;
  if (!player.room || player.state.isDead) return false;
  const prev = world.doors?.[player.room.name]?.[doorName];
  if (!prev?.destMap || !prev.destDoor) return false;
  if (!isWithinDoorRange(player, prev)) return false;
  const next = world.doors?.[prev.destMap]?.[prev.destDoor];
  if (!next) return false;
  return moveCharacterToRoom(player, prev.destMap, doorArrival(player, prev, next));
}

/** Brings a dead player back, whole, at their spawn point. */
export function respawn(player: Player) {
  if (!player.room || !player.state.isDead) return false;
  const { roomName, x, y } = player.spawn ?? PLAYER_DEFAULT_SPAWN;
  player.state.isDead = false;
  player.fillHpMp();
  return moveCharacterToRoom(player, roomName, { x, y }, { isRespawn: true });
}
