import type { StatBag } from "@/rules/stats";

/** A resource an attack can drain from its victim into the attacker. */
export type DrainResource = "hp" | "mp";

/** The stat that drains each resource, as a percentage of physical damage, and how it rounds. */
const DRAIN_STATS: Record<DrainResource, { stat: string; round: (n: number) => number }> = {
  hp: { stat: "hpSteal", round: Math.round },
  mp: { stat: "mpSteal", round: Math.floor },
};

export interface Drain {
  resource: DrainResource;
  amount: number;
}

/**
 * What one attack drains: each resource with a steal stat gets its share of the damage the hit
 * actually dealt (all of it, elements too, but no overkill past the victim's hp). A hit too small
 * for a whole point drains nothing, so quick weak hits don't out-drain charged ones.
 */
export function calculateDrains(damage: number, stats: StatBag | null | undefined): Drain[] {
  const drains: Drain[] = [];
  for (const [resource, { stat, round }] of Object.entries(DRAIN_STATS)) {
    const percent = Number(stats?.[stat]);
    if (!(percent > 0)) continue;
    const amount = round((damage * percent) / 100);
    if (amount > 0) drains.push({ resource: resource as DrainResource, amount });
  }
  return drains;
}

export interface DrainHitLike {
  type: string;
  amount?: number;
  isDrain?: boolean;
  from: string;
  to: string;
}

/**
 * Folds one attack's drain hits into one per drainer and resource, summing the amounts, so a
 * swing through a crowd shows one total. The merged hit keeps the first victim as its `from`.
 */
export function mergeDrainHits<T extends DrainHitLike>(hits: T[]): T[] {
  const merged: T[] = [];
  const byKey = new Map<string, T>();
  for (const hit of hits) {
    if (!hit.isDrain) {
      merged.push(hit);
      continue;
    }
    const key = `${hit.to}:${hit.type}`;
    const total = byKey.get(key);
    if (total) {
      total.amount = (total.amount ?? 0) + (hit.amount ?? 0);
      continue;
    }
    const copy = { ...hit };
    byKey.set(key, copy);
    merged.push(copy);
  }
  return merged;
}
