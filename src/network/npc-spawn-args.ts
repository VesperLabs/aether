import type { ActorBehaviors } from "@/content";

/*
 * `/npc spawn <actor> [wild|follower] [count] [right hand] [left hand] [+behavior...]`: each slot
 * has its place, and its first suggestion is its default (`wild`, `1`, `none`), so filling a later
 * slot is a pick or two away. Slots left off take their default. `+` flags go anywhere after the
 * actor and merge behaviors over the actor's own. Read by `server/admin/npc-cheats.ts`.
 */

/** What each `+flag` turns on, merged over the actor's behaviors; the hint says what it does. */
export const SPAWN_BEHAVIOR_FLAGS: Record<string, { behaviors: ActorBehaviors; hint: string }> = {
  "+hostile": { behaviors: { fight: { starts: "onSight" } }, hint: "attacks on sight" },
  "+harmless": { behaviors: { fight: false }, hint: "never fights" },
  "+skittish": { behaviors: { skittish: {} }, hint: "flees when you come near" },
  "+grow": { behaviors: { grow: {} }, hint: "levels from its kills" },
  "+loot": { behaviors: { loot: {} }, hint: "picks up drops" },
  "+trade": { behaviors: { loot: {}, trade: { sellWhen: 1 } }, hint: "loots and sells to keepers" },
  "+travel": { behaviors: { travel: { route: "roam", stay: 10_000 } }, hint: "walks door to door" },
};

/** An argument, as `ChatArg` has it. */
interface SpawnArg {
  name: string;
  kind: "text" | "number" | "item";
  optional: true;
  words?: readonly string[];
}

/** Whether they are yours. */
export const SPAWN_SIDES = ["wild", "follower"] as const;
/** The word for a hand left as the actor has it. */
export const EMPTY_HAND = "none";

const FLAG_WORDS = Object.keys(SPAWN_BEHAVIOR_FLAGS);

export const NPC_SPAWN_ARGS: SpawnArg[] = [
  { name: "wild|follower", kind: "text", optional: true, words: SPAWN_SIDES },
  { name: "count", kind: "number", optional: true },
  /* A behavior flag may take a hand's place */
  { name: "right hand", kind: "item", optional: true, words: [EMPTY_HAND, ...FLAG_WORDS] },
  { name: "left hand", kind: "item", optional: true, words: [EMPTY_HAND, ...FLAG_WORDS] },
  {
    name: "+behavior",
    kind: "text",
    optional: true,
    words: FLAG_WORDS,
  },
];

const SIDE_OPTIONS = [
  { value: "wild", hint: "default: they fight anyone", pinned: true },
  { value: "follower", hint: "temporary: they follow and fight for you", pinned: true },
];
const COUNT_OPTIONS = [
  { value: "1", hint: "default", pinned: true },
  ...[2, 3, 5, 10].map((count) => ({ value: String(count), hint: "how many" })),
];
const HAND_OPTION = { value: EMPTY_HAND, hint: "default: what the actor holds", pinned: true };
const HELD_TYPES = ["weapon", "bow", "crossbow", "shield"];
const FLAG_OPTIONS = Object.entries(SPAWN_BEHAVIOR_FLAGS).map(([value, { hint }]) => ({
  value,
  hint,
}));

/** Suggestions for slot `slot` after the actor (0 is wild or follower), its default first. */
export function completeNpcSpawn<T extends { itemType?: string }>(
  slot: number,
  items: readonly T[],
) {
  if (slot === 0) return SIDE_OPTIONS;
  if (slot === 1) return COUNT_OPTIONS;
  /* Behavior flags may come in place of the hands, or after them */
  if (slot > 3) return FLAG_OPTIONS;
  const held = items.filter(({ itemType }) => HELD_TYPES.includes(itemType ?? ""));
  return [HAND_OPTION, ...held, ...FLAG_OPTIONS];
}
