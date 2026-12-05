import {
  NPC_FOLLOW_DISTANCE,
  NPC_FOLLOW_FLY_DISTANCE,
  NPC_FOLLOW_PATH_DISTANCE,
  NPC_HOME_RANGE,
  NPC_MILL_RANGE,
} from "../constants";
import { decideMill } from "../mill";
import type { NpcMovement } from "../decide";
import { behaviorOptions } from "../behavior-options";
import { getCharacterDirection } from "@/rules/world";
import { checkInRange, distanceBetween } from "../range";
import type { BehaviorContext, NpcBehavior } from "./types";

/* What every NPC does whatever its `behaviors`: driven by its parts and state, never listed. */

/** Pulled too far from spawn: walk home, ignoring everyone, and heal on arrival. */
export const reset: NpcBehavior = {
  score: ({ isResetting }) => (isResetting ? 1.2 : 0),
  move: ({ input }) =>
    checkInRange(input.npc, input.npc.home ?? input.npc.startingCoords, NPC_HOME_RANGE)
      ? { type: "standStill" }
      : { type: "returnToSpawn", pathed: true },
};

/**
 * Stay close to a leader, waiting at heel when near. While the leader stands still a while, it
 * mills about near them instead, and errands (selling, shopping) come first.
 */
export const follow: NpcBehavior = {
  score: ({ input }) => (input.leader ? (input.leaderIdle ? 0.5 : 0.65) : 0),
  move: ({ input }, rng) => {
    const distance = distanceBetween(input.npc, input.leader);
    if (input.leaderIdle && distance <= NPC_MILL_RANGE) return mill(input, rng);
    if (distance <= NPC_FOLLOW_DISTANCE) return { type: "standStill" };
    return { type: "follow", pathed: distance > NPC_FOLLOW_PATH_DISTANCE };
  },
  /*
   * One that takes to the air when scared (a caught sparrow) flies to catch up when left behind,
   * and stays up until it is back at heel, then lands.
   */
  habitat: ({ input }) => {
    const skittish = behaviorOptions(input.npc, "skittish");
    if (!skittish || !skittish.to || !input.leader) return undefined;
    const distance = distanceBetween(input.npc, input.leader);
    const flying = !!input.state.habitat;
    return distance > (flying ? NPC_FOLLOW_DISTANCE : NPC_FOLLOW_FLY_DISTANCE)
      ? skittish.to
      : undefined;
  },
};

/** Strolls a few steps, pauses, strolls again (see `mill.ts`). */
function mill(input: BehaviorContext["input"], rng: () => number): NpcMovement {
  const { time, state, npc } = input;
  const step = decideMill(
    {
      time,
      nextWanderAt: state.nextWanderAt,
      walkSpeed: npc.stats?.walkSpeed as number,
      moving: !!(npc.vx || npc.vy),
    },
    rng,
  );
  return { type: "wander", ...step };
}

/** Stuck in a wall or off the map: head home. */
export const unstuck: NpcBehavior = {
  score: ({ input }) => (input.isOutOfBounds ? 0.95 : 0),
  /* TODO: Improve this so that it moves toward the nearest open tile instead */
  move: () => ({ type: "returnToSpawn", pathed: true }),
};

/** Stand still while someone is talking to it, turned to face them. */
export const talk: NpcBehavior = {
  score: ({ input }) => (input.npc.talker ? 0.7 : 0),
  move: ({ input }) => ({
    type: "talk",
    face: getCharacterDirection(input.npc, input.npc.talker ?? input.npc),
  }),
};

/** Stand still: the last resort when nothing else applies (no `wander`). */
export const idle: NpcBehavior = {
  score: () => 0.01,
  move: () => ({ type: "standStill" }),
};
