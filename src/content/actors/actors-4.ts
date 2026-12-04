import type { ActorDefinition } from "./actor-types";

/** Adventurers: actors with no shop or quests of their own, out and about like players. */
export const actors4 = {
  adventurer: {
    flavor:
      "Fresh off the road, out to make a name: picks up whatever falls, sells it in town and moves on.",
    charClass: "warrior",
    profile: { userName: "Adventurer", race: "human", randomLook: true },
    baseStats: { level: 1 },
    equipment: {
      handLeft: "hatchet",
      armor: "linenRobe",
      pants: "rawhidePants",
    },
    /* Lives like a new player: fights back, loots, sells, roams map to map and levels up */
    behaviors: { loot: {}, trade: {}, travel: { route: "roam" }, grow: {} },
  },
  loiterer: {
    flavor: "An apprentice mage who would rather people-watch than study.",
    charClass: "mage",
    profile: {
      userName: "Loiterer",
      race: "human",
      gender: "female",
      face: { texture: "face-1" },
      hair: { texture: "hair-4", tint: "0x88FFFF" },
    },
    baseStats: { level: 1 },
    equipment: {
      handLeft: "wand",
      armor: "linenRobe",
      pants: "rawhidePants",
    },
    behaviors: { guard: {} },
  },
} as const satisfies Readonly<Record<string, ActorDefinition>>;
