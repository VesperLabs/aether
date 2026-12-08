import { buffList, type BuffDefinition } from "@/content";
import {
  bossBreaksFree,
  isCatchable,
  isWithinCatchLevel,
  rollCatch,
  tooStrongToCatch,
} from "@/rules/capture";
import type { GameEventBus } from "@/rules/world";
import { catchAsOwned } from "./catching";
import { canOwn } from "./owned-npcs";
import { canKeepPet, PETS_FULL } from "./pets";
import { catchTargetOf } from "./catch-target";
import { isInRoom } from "./player-room";
import type { ServerWorld } from "./server-world";

/*
 * Capture: a thrown ball is the `pokeball` spell, and whoever it hits struggles in the `capturing`
 * debuff. When a buff with the `catch` hook runs out, its caster may catch its wearer: still wild,
 * both still in the same room, it is no higher level than they are, and the roll goes their way (better balls put on a higher level). Otherwise it simply breaks free.
 */
export function subscribeCapture(bus: GameEventBus, world: ServerWorld) {
  return bus.on("buffExpired", ({ name, wearerId, casterId, level }) => {
    const definition = (buffList as Record<string, BuffDefinition>)[name];
    if (definition?.onExpire !== "catch" || !casterId) return;
    const wild = world.npcs[wearerId];
    const thrower = world.players[casterId];
    if (!wild || !canOwn(wild) || !isInRoom(thrower)) return;
    /* A boss always breaks free, and they hear why */
    if (wild.boss) {
      const message = bossBreaksFree(wild.profile?.userName ?? wild.name);
      world.io.to(thrower.socketId).emit("message", { type: "error", message });
      return;
    }
    if (!isCatchable(catchTargetOf(wild))) return;
    if (wild.room.name !== thrower.roomName) return;
    /* Only mobs at the thrower's level or below: anything stronger always breaks free */
    const wildLevel = wild.baseStats.level;
    if (!isWithinCatchLevel(wildLevel, thrower.baseStats.level)) {
      const message = tooStrongToCatch(wild.profile?.userName ?? wild.name, wildLevel);
      world.io.to(thrower.socketId).emit("message", { type: "error", message });
      return;
    }
    if (!rollCatch(world.dice.random, level)) return;
    /* It would have been caught, but there is no room for it: it breaks free, and they hear why */
    if (!canKeepPet(thrower)) {
      world.io.to(thrower.socketId).emit("message", { type: "error", message: PETS_FULL });
      return;
    }
    catchAsOwned(world, thrower, wild, [], { asPet: true });
  });
}
