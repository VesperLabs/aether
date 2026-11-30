import type { HitMessage } from "@/network";
import type { ServerWorld } from "./server-world";

/**
 * A flying shot that reached someone: its id, and where it touched each victim it hit, as an offset
 * from their feet. Carried with the hit so its hits are tagged once they are rolled, which for an
 * NPC's hit on a player may be a moment later (see `landOnPlayer`).
 */
export interface ShotContact {
  id: string;
  spots: Record<string, { x: number; y: number }>;
}

/** Where a shot at `at` touches each of `ids`, from their feet. */
export function contactShot(
  id: string,
  at: { x: number; y: number },
  ids: readonly string[],
  victims: readonly { id: string; x: number; y: number }[],
): ShotContact {
  const spots: ShotContact["spots"] = {};
  for (const victim of victims) {
    if (!ids.includes(victim.id)) continue;
    spots[victim.id] = { x: Math.round(at.x - victim.x), y: Math.round(at.y - victim.y) };
  }
  return { id, spots };
}

/**
 * Sends the room the hits just rolled. Those a flying `shot` carried name it and where it touched,
 * so each client plays that shot's impact (stuck, glanced off) from the same message as its damage.
 */
export function sendHits(
  world: ServerWorld,
  roomName: string,
  hits: HitMessage[],
  shot?: ShotContact,
) {
  const tagged = shot
    ? hits.map((hit) => {
        const spot = shot.spots[hit.to];
        return spot ? { ...hit, shot: { id: shot.id, ...spot } } : hit;
      })
    : hits;
  world.io.to(roomName).emit("assignDamage", tagged);
}
