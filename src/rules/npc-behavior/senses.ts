import type { BehaviorId } from "@/content";
import type { PullSense } from "./pull";

/**
 * What an NPC has noticed for its opt-in behaviors, sensed by the host from the world (drops,
 * shops, doors) only for NPCs that have those behaviors, every few ticks, and cached on the NPC.
 * Behaviors score and move from this cache, so the brain stays pure.
 */
export interface NpcSenses {
  /** The nearest drop it would take, within its loot range. */
  loot?: { id: string; x: number; y: number; reach?: boolean };
  /** The shopkeeper it would sell to, once it carries enough to sell. */
  shop?: { id: string; x: number; y: number };
  /**
   * A keeper to see for a quest: to take it (`accept`), turn it in (`turnIn`), talk to them for a
   * talk objective (`talk`), or buy `amount` from their shelf `slot` for an item objective (`buy`).
   */
  quest?: {
    id: string;
    x: number;
    y: number;
    questId: string;
    intent: "accept" | "turnIn" | "talk" | "buy";
    slot?: number;
    amount?: number;
  };
  /** A keeper in its room selling gear it would wear and can afford: what it buys off their `slot`. */
  gear?: { id: string; x: number; y: number; slot: number };
  /** Food it carries that it would eat while resting, to heal faster. */
  snack?: { itemId: string };
  /** A hunter hurt in its last fight, resting until it has healed enough to hunt again. */
  recovering?: boolean;
  /** A hunter's prey's pack, to draw the prey out of it rather than fight them all. */
  pull?: PullSense;
  /** The door it heads for next on its route, once its stay is up. */
  door?: { name: string; x: number; y: number };
}

/** How often each opt-in behavior's senses run, in ticks: the world changes slower than a tick. */
const SENSE_EVERY: { readonly [K in BehaviorId]?: number } = {
  hunt: 10,
  quest: 20,
  /* Often: a drop is noticed as it lands, before the next fight or a rest */
  loot: 4,
  trade: 20,
  /* Shelves change slowly, and so does its gold */
  equip: 40,
  travel: 20,
};

/** Whether `id`'s senses are due on tick `tick`. NPCs are spread out by `offset` so they don't all sense at once. */
export function isSenseDue(id: BehaviorId, tick: number, offset = 0) {
  const every = SENSE_EVERY[id];
  return !!every && (tick + offset) % every === 0;
}

/** Close enough to a point to act on it (grab, talk, use a door), px. */
export const NPC_REACH_RANGE = 24;
