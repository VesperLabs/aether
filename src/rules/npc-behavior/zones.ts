/*
 * Where an adventurer goes to level: maps rated by their mobs' level. It works its way up, from
 * maps at its own level to a little above, as a player does.
 */

/** How far over its own level a map's mobs may be for it to head there. */
const ZONE_LEVEL_REACH = 2;

/** A map's level: the median level of the mobs placed there. */
export function zoneLevel(mobLevels: readonly number[]) {
  if (!mobLevels.length) return undefined;
  const sorted = [...mobLevels].sort((a, b) => a - b);
  return sorted[Math.floor((sorted.length - 1) / 2)];
}

/** Whether a map of `zone` level suits a character of `level`: its own level to a little above. */
const suitsLevel = (zone: number, level: number) =>
  zone >= level - ZONE_LEVEL_REACH && zone <= level + ZONE_LEVEL_REACH;

/** Whether a map of `zone` level is one it can wander into: not above what it can take on. */
export const isZoneInReach = (zone: number | undefined, level: number) =>
  zone === undefined || zone <= level + ZONE_LEVEL_REACH;

/**
 * The map to level in: the nearest (fewest doors) whose level suits `level`, the closer to its
 * level the better on a tie. With none, the toughest it can still take on, else the gentlest.
 */
export function pickZone(
  level: number,
  zoneLevels: Readonly<Record<string, number>>,
  hops: Readonly<Record<string, number>>,
): string | undefined {
  const reachable = Object.keys(zoneLevels).filter((map) => map in hops);
  const fitting = reachable
    .filter((map) => suitsLevel(zoneLevels[map], level))
    .sort(
      (a, b) =>
        hops[a] - hops[b] || Math.abs(zoneLevels[a] - level) - Math.abs(zoneLevels[b] - level),
    );
  if (fitting.length) return fitting[0];
  const below = reachable
    .filter((map) => zoneLevels[map] < level)
    .sort((a, b) => zoneLevels[b] - zoneLevels[a]);
  if (below.length) return below[0];
  return reachable.sort((a, b) => zoneLevels[a] - zoneLevels[b])[0];
}
