import type { Strikable } from "@/content";

/**
 * How far a strikable spell (a smoke bomb) flies when struck by a swing let go `charge` full (0 a
 * tap, 1 a full charge): from the least of its `range` to the most.
 */
export function getStrikeRange(strikable: Strikable, charge = 0) {
  return byCharge(strikable.range, charge);
}

/** From the tap's end of `[tap, charged]` to the charged end, by how full the swing was. */
function byCharge([tap, charged]: readonly [number, number], charge = 0) {
  return tap + (charged - tap) * Math.max(0, Math.min(1, charge));
}

/**
 * The velocity a struck spell flies off at: along the swing's aim, `angle` in radians (any way,
 * diagonals too: a swinger stands still), faster the fuller the swing's `charge`.
 */
export function getStrikeVelocity(strikable: Strikable, angle: number, charge = 0) {
  const speed = byCharge(strikable.speed, charge);
  return { x: Math.cos(angle) * speed, y: Math.sin(angle) * speed };
}

/** Where a strikable spell's body is: `height` above the ground point it sits on, `radius` round. */
export function getStrikableBody(strikable: Strikable, at: { x: number; y: number }) {
  return { kind: "circle" as const, x: at.x, y: at.y - strikable.height, radius: strikable.radius };
}
