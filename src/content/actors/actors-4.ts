import type { ActorDefinition } from "./actor-types";

/** Adventurers: no shop or quests of their own, out and about like players. */
export const actors4 = {
  adventurer: {
    flavor:
      "Fresh off the road, out to make a name: picks up whatever falls, sells it in town and moves on.",
    charClass: "warrior",
    randomClass: true,
    playerLike: true,
    profile: { userName: "Adventurer", race: "human", randomLook: true, randomName: true },
    baseStats: { level: 1 },
    /* Its class's starting weapon and spell come with it (`randomClass`) */
    equipment: {
      armor: "linenRobe",
      pants: "rawhidePants",
    },
    /* Lives like a new player: hunts mobs, loots, sells, roams map to map and levels up */
    behaviors: {
      /* Gets away once when a fight goes badly, then rests up (`hunt`'s `restBelow`) */
      fight: { fleeBelow: 0.3 },
      hunt: {},
      quest: {},
      loot: {},
      equip: {},
      trade: {},
      travel: { route: "roam", stay: 20_000 },
      grow: {},
      party: {},
      narrate: {},
    },
  },
} as const satisfies Readonly<Record<string, ActorDefinition>>;
