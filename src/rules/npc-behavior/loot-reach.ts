/*
 * Walking to a drop can stall: it lies against a rock, or there is no way round to it. A player
 * would reach over, or give up; so does an NPC. Progress is a distance remembered between
 * sensings, so this is a few comparisons, never another path search.
 */

/** Gaining less than this, px, counts as not getting closer. */
const PROGRESS_PX = 4;
/** Not getting closer for this long, ms, it is stuck. */
const STUCK_MS = 1200;

/** How it is getting on with the drop it is after. */
export interface LootApproach {
  lootId: string;
  /** The closest it has got, px. */
  closest: number;
  /** When it last got closer. */
  movedAt: number;
}

/**
 * Where it stands with drop `lootId` at `distance`: `stuck` once it hasn't got closer in a while.
 * The caller grabs a stuck drop from where it stands if it can reach, and gives up on it if not.
 */
export function approachLoot(
  approach: LootApproach | undefined,
  lootId: string,
  distance: number,
  now: number,
): { approach: LootApproach; stuck: boolean } {
  if (approach?.lootId !== lootId || distance < approach.closest - PROGRESS_PX) {
    return { approach: { lootId, closest: distance, movedAt: now }, stuck: false };
  }
  return { approach, stuck: now - approach.movedAt >= STUCK_MS };
}
