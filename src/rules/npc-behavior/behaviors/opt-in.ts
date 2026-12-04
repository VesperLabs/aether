import type { Point } from "@/rules/world";
import { checkInRange } from "../range";
import { NPC_REACH_RANGE } from "../senses";
import { NPC_TALK_RANGE } from "../constants";
import type { NpcBehavior } from "./types";

/*
 * Behaviors an actor has only when its content lists them. They read what the host sensed for
 * them (`input.senses`), walk there, and act through the same intents a player's commands map to.
 */

/** Close enough to a drop to call it underfoot, px from its middle. */
const ON_DROP_RANGE = 3;
const isOnDrop = (npc: Point, drop: Point) =>
  Math.hypot(drop.x - npc.x, drop.y - npc.y) <= ON_DROP_RANGE;

/** Walks onto the nearest drop it would take, then picks it up. Never ranks above a fight. */
export const loot: NpcBehavior = {
  optIn: "loot",
  score: ({ input }) => (input.senses?.loot ? 0.5 : 0),
  move: ({ input }) => {
    const drop = input.senses?.loot;
    if (!drop || isOnDrop(input.npc, drop)) return { type: "standStill" };
    return { type: "walkTo", to: drop, pathed: true };
  },
  act: ({ input }) => {
    const drop = input.senses?.loot;
    return drop && isOnDrop(input.npc, drop) ? { type: "grab", lootId: drop.id } : undefined;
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

/** A hunter hurt in its last fight stands and rests until it has healed (see `hunt`'s `restBelow`). */
export const recover: NpcBehavior = {
  optIn: "hunt",
  score: ({ input }) => (input.senses?.recovering ? 0.45 : 0),
  move: () => ({ type: "standStill" }),
};

/** Walks to a keeper for its quest: to take it, talk, buy what it needs, or turn it in. */
export const quest: NpcBehavior = {
  optIn: "quest",
  score: ({ input }) => (input.senses?.quest ? 0.52 : 0),
  move: ({ input }) => {
    const keeper = input.senses?.quest;
    if (!keeper || checkInRange(input.npc, keeper, NPC_TALK_RANGE / 2))
      return { type: "standStill" };
    return { type: "walkTo", to: keeper, pathed: true };
  },
  act: ({ input }) => {
    const keeper = input.senses?.quest;
    if (!keeper || !checkInRange(input.npc, keeper, NPC_TALK_RANGE / 2)) return undefined;
    const { id: npcId, questId, intent } = keeper;
    if (intent === "talk") return { type: "talkTo", npcId };
    if (intent === "buy")
      return { type: "buy", npcId, slot: keeper.slot ?? 0, amount: keeper.amount ?? 1 };
    return { type: intent === "turnIn" ? "turnInQuest" : "acceptQuest", npcId, questId };
  },
};
