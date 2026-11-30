import { getProcScale, rollPierce, type ShotPierce } from "@/rules/combat";
import type { StatBag } from "@/rules/stats";
import type { ServerCharacter } from "./character";

/** A shot leaving now: how many foes it pierces (its bow's `onShoot` proc) and what it keeps. */
export function rollShotPierce(shooter: ServerCharacter, swingStats: StatBag): ShotPierce {
  if (!shooter.hasRangedWeapon()) return { count: 0, keep: 1 };
  const scale = getProcScale(shooter.state.swingCharge);
  return rollPierce(swingStats.triggers, shooter.world.rng, scale);
}

/**
 * A pierced shot's hits, one foe at a time: each lands with `keep` of the damage of the one
 * before, as many foes on as it has `passed`. Returns how many it has passed now.
 */
export function landPierced(
  shooter: ServerCharacter,
  ids: readonly string[],
  { keep, passed }: { keep: number; passed: number },
  hit: (ids: string[]) => void,
) {
  let count = passed;
  for (const id of ids) {
    shooter.state.hitDamageShare = keep ** count++;
    hit([id]);
  }
  shooter.state.hitDamageShare = undefined;
  return count;
}
