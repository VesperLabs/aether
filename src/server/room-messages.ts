import type { GameEventBus } from "@/rules/world";
import { broadcastPlayerJoin } from "./net/room-broadcast";
import { getRoomState } from "./net/room-sync";
import { legacyUpdateMemberRoom } from "./party-adapter";
import type { ServerWorld } from "./server-world";

/**
 * A player changed rooms (a door, a respawn, a teleport): their socket follows, the old room
 * loses them, the new one meets them, and their own client gets the whole new room.
 */
export function subscribeRoomMessages(bus: GameEventBus, world: ServerWorld) {
  return bus.on("characterMovedRoom", ({ characterId, fromRoom, toRoom, isRespawn }) => {
    const player = world.players[characterId];
    if (!player) return;
    const { io } = world;
    if (fromRoom !== toRoom) {
      io.in(characterId).socketsLeave(fromRoom);
      io.in(characterId).socketsJoin(toRoom);
      io.to(fromRoom).except(characterId).emit("remove", characterId);
    }
    const lastTeleport = world.now();
    broadcastPlayerJoin(
      world,
      toRoom,
      player,
      isRespawn ? { isRespawn, lastTeleport } : { lastTeleport },
    );
    const heroInit = { ...getRoomState(world, toRoom, characterId), socketId: characterId };
    if (isRespawn) io.to(characterId).emit("heroInit", heroInit, { isRespawn: true });
    else io.to(characterId).emit("heroInit", heroInit);
    // announce room has changed to the party
    // TODO: need a better way of sending a persistant party state instead of this
    legacyUpdateMemberRoom(world, player);
  });
}
