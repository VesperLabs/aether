import type { GameEventBus } from "@/rules/world";
import type { GameIo } from "@/network";

/**
 * Turns every character's combat events into the messages its room plays back. A player's own
 * swings and instant spells are drawn by their client as they press, so those skip the sender (an
 * NPC id names no socket, so skipping it skips nobody).
 */
export function subscribeCombatMessages(bus: GameEventBus, io: GameIo) {
  const offs = [
    bus.on("characterAttacked", ({ characterId, roomName, ...attack }) => {
      io.to(roomName)
        .except(characterId)
        .emit("characterAttack", { id: characterId, ...attack });
    }),
    bus.on("characterCast", ({ characterId, roomName, abilitySlot, castAngle }) => {
      io.to(roomName)
        .except(characterId)
        .emit("characterCastSpell", { id: characterId, abilitySlot, castAngle });
    }),
    bus.on("characterCastStarted", ({ characterId, roomName, ...cast }) => {
      io.to(roomName).emit("characterCastStarted", { id: characterId, ...cast });
    }),
    bus.on("characterCastCancelled", ({ characterId, roomName }) => {
      io.to(roomName).emit("characterCastCancelled", { id: characterId });
    }),
    bus.on(
      "characterCastLanded",
      ({ characterId, roomName, abilitySlot, castAngle, isFollowUp }) => {
        io.to(roomName).emit("characterCastLanded", {
          id: characterId,
          abilitySlot,
          castAngle,
          isFollowUp,
        });
      },
    ),
    bus.on("characterStatChanged", ({ characterId, roomName, type, amount }) => {
      io.to(roomName).emit("characterStatChanged", { id: characterId, type, amount });
    }),
  ];
  return () => offs.forEach((off) => off());
}
