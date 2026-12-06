import { getAngleFromDirection, type Point } from "@/rules/world";

/** Half the cone behind a character that counts as its back, in degrees: 120° in all. */
const BACK_HALF_ANGLE = 60;

/**
 * Whether `attacker` stands at `victim`'s back: within the cone opposite the way it faces, so it
 * can't see the blow coming (backstab).
 */
export function isBehind(attacker: Point, victim: Point & { direction?: string }) {
  const dx = attacker.x - victim.x;
  const dy = attacker.y - victim.y;
  if (!dx && !dy) return false;
  const toAttacker = (Math.atan2(dy, dx) * 180) / Math.PI;
  const back = getAngleFromDirection(victim.direction ?? "down") + 180;
  const off = Math.abs(((((toAttacker - back) % 360) + 540) % 360) - 180);
  return off <= BACK_HALF_ANGLE;
}
