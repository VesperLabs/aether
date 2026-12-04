import { isDoubleStrike, otherHand, SWING_MS } from "@/rules/combat";
import type { ServerCharacter } from "../character";
import { swing, type AttackRequest } from "./swing";

interface PendingStrike {
  at: number;
  request: AttackRequest;
}

/** Each character's queued second swipe, if a double strike is under way. */
const pending = new WeakMap<ServerCharacter, PendingStrike>();

/**
 * After a plain swing: a dual-wielder's charged release (past a tap) queues the other hand's swipe at the
 * same charge, once the first swing's pose ends. Its client draws that swipe on its own.
 */
export function queueDoubleStrike(player: ServerCharacter, request: AttackRequest) {
  const charge = player.state.swingCharge ?? 0;
  if (request.abilitySlot || !isDoubleStrike(charge, player)) return;
  const count = otherHand(player.state.lastAttackCount ?? 1);
  pending.set(player, {
    at: player.world.now() + SWING_MS,
    request: { ...request, count, charge },
  });
}

/** Swings a queued second swipe once due, and shows it to everyone else in the room. */
export function updateDoubleStrike(player: ServerCharacter) {
  const strike = pending.get(player);
  if (!strike || player.world.now() < strike.at) return;
  pending.delete(player);
  const { roomName, characterId } = player;
  const swung = swing(player, strike.request);
  if (!swung || !roomName) return;
  const { count, direction, castAngle } = strike.request;
  player.world.events.emit("characterAttacked", {
    characterId,
    roomName,
    count: count ?? 1,
    direction: direction ?? undefined,
    castAngle: castAngle ?? undefined,
    ...swung,
  });
}
