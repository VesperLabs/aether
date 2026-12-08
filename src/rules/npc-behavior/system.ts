import type { GameEventBus } from "@/rules/world";

/** Least threat a harmless strike (a thrown ball, a debuff) puts on, so its victim still turns on them. */
const STRUCK_THREAT = 10;

/**
 * Threat reacts to `characterDamaged`: an NPC that took damage gains threat on whoever dealt it, a
 * player or another NPC. A `characterStruck` that did no damage (a pokeball) still adds a little,
 * so whatever was hit chases and fights back. `addThreat` applies it; non-NPC victims are ignored
 * by the caller. Returns an unsubscribe function.
 */
export function subscribeThreat(
  bus: GameEventBus,
  addThreat: (victimId: string, attackerId: string, amount: number) => void,
) {
  const offDamaged = bus.on("characterDamaged", ({ victimId, attackerId, amount }) => {
    if (attackerId && attackerId !== victimId) addThreat(victimId, attackerId, amount);
  });
  const offStruck = bus.on("characterStruck", ({ victimId, attackerId }) => {
    if (attackerId !== victimId) addThreat(victimId, attackerId, STRUCK_THREAT);
  });
  return () => {
    offDamaged();
    offStruck();
  };
}
