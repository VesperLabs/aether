import type { Point } from "@/rules/world";
import { checkInRange } from "../range";
import { NPC_REACH_RANGE } from "../senses";
import { NPC_TALK_RANGE } from "../constants";
import type { NpcMovement } from "../decide";
import type { BehaviorContext, NpcBehavior } from "./types";

/*
 * Behaviors an actor has only when its content lists them. They read what the host sensed for
 * them (`input.senses`), walk there, and act through the same intents a player's commands map to.
 */

/**
 * Walks to `to`: straight there when nothing is in the way, else along a path. A path runs through
 * tile centres, and the first can lie behind it: it would turn back, then come round to `to`.
 */
function walkTo(input: BehaviorContext["input"], to: Point): NpcMovement {
  return { type: "walkTo", to, pathed: !input.canTravel || !input.canTravel(to) };
}

/**
 * Close enough to a drop to pick it up, px from its middle: a short reach, as a player grabs from a
 * step away, not to the pixel. A drop against a wall or a rock (a shiny spot) is reached over, not
 * walked into; nudged apart from others near it, it would jitter round the exact spot. Well inside
 * the grab range (`LOOT_GRAB_RANGE`), so the grab always lands.
 */
const ON_DROP_RANGE = 32;
const isOnDrop = (npc: Point, drop: Point) =>
  Math.hypot(drop.x - npc.x, drop.y - npc.y) <= ON_DROP_RANGE;

/**
 * Walks onto the nearest drop it would take, then picks it up. Never ranks above a fight. One that
 * follows someone (a party adventurer) only senses drops near them, so it may leave their heel for one.
 */
export const loot: NpcBehavior = {
  optIn: "loot",
  score: ({ input }) => (input.senses?.loot ? (input.leader ? 0.7 : 0.5) : 0),
  move: ({ input }) => {
    const drop = input.senses?.loot;
    if (!drop || isOnDrop(input.npc, drop) || drop.reach) return { type: "standStill" };
    return walkTo(input, drop);
  },
  act: ({ input }) => {
    const drop = input.senses?.loot;
    /* On it, or stuck beside it and reaching over */
    return drop && (isOnDrop(input.npc, drop) || drop.reach)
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
    return walkTo(input, shop);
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
    return walkTo(input, door);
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
  /* Eats while it rests, to heal faster, as a player would */
  act: ({ input }) => {
    const snack = input.senses?.snack;
    return snack ? { type: "consume", itemId: snack.itemId } : undefined;
  },
};

/** Walks to a keeper selling gear it would wear and buys it. Sells first, so it shops with that gold. */
export const shopping: NpcBehavior = {
  optIn: "equip",
  score: ({ input }) => (input.senses?.gear ? 0.54 : 0),
  move: ({ input }) => {
    const gear = input.senses?.gear;
    if (!gear || checkInRange(input.npc, gear, NPC_TALK_RANGE / 2)) return { type: "standStill" };
    return walkTo(input, gear);
  },
  act: ({ input }) => {
    const gear = input.senses?.gear;
    return gear && checkInRange(input.npc, gear, NPC_TALK_RANGE / 2)
      ? { type: "buy", npcId: gear.id, slot: gear.slot, amount: 1 }
      : undefined;
  },
};

/**
 * Walks to a keeper for its quest: to take it, talk, buy what it needs, or turn it in. A keeper in
 * its room comes first, before selling, shopping or looting (and its hunt waits too).
 */
export const quest: NpcBehavior = {
  optIn: "quest",
  score: ({ input }) => (input.senses?.quest ? 0.6 : 0),
  move: ({ input }) => {
    const keeper = input.senses?.quest;
    if (!keeper || checkInRange(input.npc, keeper, NPC_TALK_RANGE / 2))
      return { type: "standStill" };
    return walkTo(input, keeper);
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
