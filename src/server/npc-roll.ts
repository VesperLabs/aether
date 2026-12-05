import { findSpell } from "@/content";
import type { GameEventBus } from "@/rules/world";
import { isRollSpell } from "@/rules/movement";
import { planNpcRoll } from "@/rules/npc-behavior";
import { findCharacter } from "./find-character";
import type { Npc } from "./npc";
import type { ServerWorld } from "./server-world";

/** Whether it knows the dodge (adventurers start with it, as players do). */
function knowsRoll(npc: Npc) {
  return Object.values(npc.abilities ?? {}).some((item) => isRollSpell(findSpell(item?.base)));
}

/** Rolls back along `angle` (radians): hits miss it for a moment, as a player's roll does. */
function startNpcRoll(npc: Npc, angle: number) {
  const now = npc.world.now();
  Object.assign(npc.state, { lastDodge: now, dodgeSeenAt: now, dodgeAngle: angle });
  npc.world.events.emit("characterRolled", {
    characterId: npc.id,
    roomName: npc.room.name,
    angle,
  });
}

/**
 * An NPC that knows the dodge sees attacks wound up at it and, every once in a while, rolls away
 * from the attacker just before one lands.
 */
export function subscribeNpcRolls(bus: GameEventBus, world: ServerWorld) {
  return bus.on("characterCastStarted", ({ characterId, targetId, castMs }) => {
    const npc = targetId ? world.npcs[targetId] : undefined;
    if (!npc || npc.state.isDead || !knowsRoll(npc)) return;
    const now = world.now();
    const delay = planNpcRoll({
      windupMs: castMs,
      now,
      lastDodge: npc.state.lastDodge,
      roll: npc.rng(),
    });
    if (delay === undefined) return;
    npc.timers.after(delay, () => {
      const attacker = findCharacter(world, characterId);
      if (npc.state.isDead || !attacker || attacker.roomName !== npc.room.name) return;
      startNpcRoll(npc, Math.atan2(npc.y - attacker.y, npc.x - attacker.x));
    });
  });
}
