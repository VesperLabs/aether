import { checkInRange } from "../range";
import { NPC_REACH_RANGE } from "../senses";
import { NPC_TALK_RANGE } from "../constants";
import type { NpcBehavior } from "./types";

/*
 * Behaviors an actor has only when its content lists them. They read what the host sensed for
 * them (`input.senses`), walk there, and act through the same intents a player's commands map to.
 */

/** Walks to the nearest drop it would take and picks it up. Never ranks above a fight. */
export const loot: NpcBehavior = {
  optIn: "loot",
  score: ({ input }) => (input.senses?.loot ? 0.5 : 0),
  move: ({ input }) => {
    const drop = input.senses?.loot;
    if (!drop || checkInRange(input.npc, drop, NPC_REACH_RANGE)) return { type: "standStill" };
    return { type: "walkTo", to: drop, pathed: true };
  },
  act: ({ input }) => {
    const drop = input.senses?.loot;
    return drop && checkInRange(input.npc, drop, NPC_REACH_RANGE)
      ? { type: "grab", lootId: drop.id }
      : undefined;
  },
};

/** Takes what it looted to a shopkeeper and sells it. */
export const trade: NpcBehavior = {
  optIn: "trade",
  score: ({ input }) => (input.senses?.shop ? 0.55 : 0),
  move: ({ input }) => {
    const shop = input.senses?.shop;
    if (!shop || checkInRange(input.npc, shop, NPC_TALK_RANGE / 2)) return { type: "standStill" };
    return { type: "walkTo", to: shop, pathed: true };
  },
  act: ({ input }) => {
    const shop = input.senses?.shop;
    return shop && checkInRange(input.npc, shop, NPC_TALK_RANGE / 2)
      ? { type: "sell", npcId: shop.id }
      : undefined;
  },
};

/** Walks to the next door on its route and through it. */
export const travel: NpcBehavior = {
  optIn: "travel",
  score: ({ input }) => (input.senses?.door ? 0.4 : 0),
  move: ({ input }) => {
    const door = input.senses?.door;
    if (!door) return { type: "standStill" };
    return { type: "walkTo", to: door, pathed: true };
  },
  act: ({ input }) => {
    const door = input.senses?.door;
    return door && checkInRange(input.npc, door, NPC_REACH_RANGE)
      ? { type: "enterDoor", doorName: door.name }
      : undefined;
  },
};
