import { NPC_TALK_RANGE } from "./constants";
import { decideMill, type MillInput, type MillPace, type WanderStep } from "./mill";
import { checkInRange, type Body } from "./range";

/** A wandering mob: longer strolls than a party adventurer's, shorter pauses. */
const WANDER_PACE: MillPace = { stroll: [800, 2000], pause: [1000, 3000] };

/**
 * Ambles about: a stroll one way, a pause, then another stroll (see `mill.ts`), so a wandering mob
 * walks somewhere and stops instead of turning every moment, and its back stays to you a while.
 */
export function decideWander(input: MillInput, rng: () => number): WanderStep {
  return decideMill(input, rng, WANDER_PACE);
}

/** Which players the NPC stops talking to because they walked off. */
export function decideTalkingEnded(
  self: Body,
  talkingIds: string[],
  getPlayer: (id: string) => Body | null | undefined,
): string[] {
  return talkingIds.filter((id) => !checkInRange(self, getPlayer(id), NPC_TALK_RANGE));
}
