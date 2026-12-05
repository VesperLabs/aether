import { idle, follow, reset, talk, unstuck } from "./built-in";
import { chase, kite, retreat } from "./fight";
import { guard } from "./guard";
import type { NpcBehavior } from "./types";
import { skittish } from "./skittish";
import { pull } from "./pull";
import { leash, wander } from "./wander";
import { loot, quest, recover, shopping, trade, travel } from "./opt-in";
import type { ActorBehaviors } from "@/content";

/** Every behavior, in tie-break order. Each scores 0 when the NPC lacks it or it doesn't apply. */
export const NPC_BEHAVIORS = {
  reset,
  chase,
  unstuck,
  guard,
  talk,
  skittish,
  leash,
  wander,
  retreat,
  kite,
  pull,
  follow,
  trade,
  shopping,
  quest,
  loot,
  recover,
  travel,
  idle,
} satisfies Record<string, NpcBehavior>;

export type NpcBehaviorId = keyof typeof NPC_BEHAVIORS;

const NPC_BEHAVIOR_IDS = Object.keys(NPC_BEHAVIORS) as NpcBehaviorId[];

/** Each NPC's behaviors, built once per set of options rather than filtered every tick. */
const activeIds = new WeakMap<object, readonly NpcBehaviorId[]>();
const NO_OPTIONS = {};

/**
 * The behaviors an NPC with these options has: every built-in one, and an opt-in one only when
 * listed. Options objects are rebuilt when they change, so this is computed once per change.
 */
export function activeBehaviorIds(behaviors: ActorBehaviors | undefined): readonly NpcBehaviorId[] {
  const key = behaviors ?? NO_OPTIONS;
  let ids = activeIds.get(key);
  if (!ids) {
    ids = NPC_BEHAVIOR_IDS.filter((id) => {
      const { optIn } = NPC_BEHAVIORS[id] as { optIn?: keyof ActorBehaviors };
      return !optIn || !!behaviors?.[optIn];
    });
    activeIds.set(key, ids);
  }
  return ids;
}
