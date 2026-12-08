import type { ActorDefinition } from "./actor-types";

export const actors3 = {
  crab: {
    charClass: "mage",
    profile: { race: "crab", userName: "Crab", tint: "0xFF6600" },
    behaviors: { fight: { fleeBelow: 0.25 } },
    flavor:
      "A shore crab with a mean pinch and a meaner temper. Trista keeps their numbers down, but there are always more.",
    baseStats: { level: 1 },
    drops: [
      { item: "crabWalkers" },
      { item: "crabCarapace" },
      { item: "crabPincers" },
      { item: "crabLegs" },
      { item: "crabClaw", chance: 3 },
    ],
  },
  raccoon: {
    charClass: "warrior",
    profile: { race: "raccoon", userName: "Raccoon" },
    behaviors: { fight: { fleeBelow: 0.25 } },
    flavor:
      "A masked bandit of the grassland. It raids packs and campfires, and it will fight you for your snacks.",
    baseStats: { level: 4 },
    biome: "forest",
    drops: [
      { item: "grapes", chance: 4 },
      { item: "smallHpPotion", chance: 10 },
    ],
  },
  slime: {
    charClass: "mage",
    profile: { race: "slime", userName: "Slime" },
    flavor:
      "A wobbling blob that absorbs anything it touches. Nobody knows what it eats, only that it's always hungry.",
    baseStats: { level: 2 },
    drops: [{ item: "blueSporangium", chance: 3 }],
  },
  butterfly: {
    charClass: "rogue",
    profile: {
      race: "butterfly",
      userName: "Butterfly",
      /* Orange, sky blue, pink, lemon, lavender, mint, white */
      tints: ["0xFFB347", "0x7FB3FF", "0xFF8FC8", "0xFFE066", "0xC8A2FF", "0x8FE3B0", "0xFFFFFF"],
    },
    flavor:
      "It drifts from flower to flower on warm days. Children chase them; nobody has ever caught one on purpose.",
    baseStats: { level: 1 },
    state: { noWorldDrops: true, noExp: true },
    behaviors: { fight: false, wander: { radius: 64 }, skittish: { speed: 1.3 } },
    active: { seasons: ["spring", "summer"], hours: [6, 20], fairWeather: true },
  },
  sparrow: {
    charClass: "rogue",
    profile: { race: "bird", userName: "Sparrow" },
    flavor:
      "It hops about the path pecking at crumbs, and is off over the rooftops the moment anyone comes near.",
    baseStats: { level: 1 },
    state: { noWorldDrops: true, noExp: true },
    behaviors: { fight: false, wander: {}, skittish: { to: "air" } },
    active: { seasons: ["spring", "summer", "fall"], hours: [6, 19] },
  },
  hornet: {
    charClass: "rogue",
    profile: { race: "bee", userName: "Hornet" },
    flavor:
      "Fat, angry and fast. You'll hear the buzzing long before you see it, and by then it's already too late.",
    baseStats: { level: 5, walkSpeed: 10 },
    biome: "forest",
    drops: [{ item: "smallHpPotion", chance: 10 }],
  },
  fish: {
    charClass: "warrior",
    profile: { race: "fish", userName: "Fish", tint: "0x8899CC" },
    flavor:
      "Lynne swears it isn't natural. It flops out of the river on purpose, just to bite the ankles of passers-by.",
    state: { noWorldDrops: true },
    behaviors: { fight: { shootsOverWalls: true } },
    abilities: { "1": "waterSpit" },
    /* Spits cost mp: enough for a handful before it falls back to biting */
    baseStats: { level: 1, maxMp: 25 },
  },
  hawkwing: {
    charClass: "rogue",
    profile: { race: "bee", tint: "0x44FFCC", scale: 1.5, userName: "Hawkwing" },
    flavor:
      "A giant hornet that rules the skies over the peaks. Its wings are prized by hunters, if they survive.",
    behaviors: { fight: { starts: "onSight" } },
    baseStats: { level: 7, walkSpeed: 20 },
    biome: "plains",
  },
  spider: {
    charClass: "warrior",
    profile: { race: "spider", userName: "Spider" },
    flavor:
      "Eight legs, too many eyes and a taste for the unwary. It waits in the dark corners of the mine for prey.",
    behaviors: { fight: { starts: "onSight" } },
    baseStats: { level: 10 },
    biome: "cave",
    drops: [
      { item: "spiderMeat", chance: 3 },
      { item: "cheese", chance: 10 },
    ],
  },
  bat: {
    charClass: "mage",
    profile: { race: "bat", userName: "Bat" },
    flavor:
      "It squeaks in the dark, circles once, then comes straight for your neck. Rarely alone in the mine.",
    behaviors: { fight: { starts: "onSight" } },
    baseStats: { level: 11 },
    biome: "cave",
    drops: [
      { item: "batMeat", chance: 3 },
      { item: "cheese", chance: 10 },
    ],
  },
  hogan: {
    charClass: "warrior",
    profile: { race: "spider", tint: "0xFF33CC", scale: 2, userName: "Hogan" },
    flavor:
      "A monstrous pink spider. The webs around its lair are thick as rope and full of the last adventurers.",
    boss: true,
    behaviors: { fight: { starts: "onSight" }, summon: { actor: "spider" } },
    baseStats: { level: 13 },
    biome: "cave",
    drops: [
      { item: "spiderMeat", chance: 2 },
      { item: "cheese", chance: 10 },
    ],
  },
  zombie: {
    charClass: "warrior",
    profile: { race: "zombie", userName: "Zombie" },
    flavor:
      "The graveyard doesn't keep its dead for long. They wander slow and stubborn, and they never sleep.",
    behaviors: { fight: { starts: "onSight" } },
    baseStats: { level: 14 },
    biome: "graveyard",
    drops: [
      { item: "mediumHpPotion", chance: 10 },
      { item: "skull", chance: 4 },
    ],
  },
  wraith: {
    charClass: "mage",
    profile: { race: "wraith", userName: "Wraith" },
    flavor:
      "A restless spirit that drifts through walls and steals the warmth from anyone foolish enough to linger.",
    behaviors: { fight: { starts: "onSight" } },
    baseStats: { level: 16 },
    biome: "graveyard",
    drops: [
      { item: "mediumHpPotion", chance: 10 },
      { item: "skull", chance: 4 },
    ],
  },
  chonks: {
    charClass: "cleric",
    profile: { race: "abomination", tint: "0x88FF88", userName: "Chonks" },
    flavor:
      "A lumbering abomination stitched from something better left buried. Slow, but it hits like a cart.",
    boss: true,
    behaviors: { fight: { starts: "onSight" }, summon: { actor: "zombie" } },
    baseStats: { level: 20 },
    biome: "graveyard",
    drops: [
      { item: "mediumHpPotion", chance: 10 },
      { item: "skull", chance: 4 },
    ],
  },
  dummy: {
    charClass: "cleric",
    profile: { race: "abomination", tint: "0xC8A878", userName: "Dummy" },
    flavor: "A stuffed sack shaped like a chonks. It takes every hit and never swings back.",
    behaviors: { fight: false, guard: {} },
    /* Enough to never fall to a training session */
    baseStats: { level: 10, maxHp: 250_000 },
    state: { noWorldDrops: true },
  },
  merman: {
    charClass: "mage",
    profile: { race: "merman", userName: "Merman" },
    flavor:
      "One of the river folk. They turned hostile when the valley fell, and now they guard what's left of it.",
    behaviors: { fight: { starts: "onSight", keepAway: true } },
    baseStats: { level: 19, waterResistance: 50 },
    biome: "waterway",
    abilities: { "1": "fireball" },
    drops: [{ item: "shell", chance: 3 }],
  },
  wyrm: {
    charClass: "warrior",
    profile: { race: "wyrm", userName: "Wyrm", scale: 1 },
    flavor:
      "The great serpent of the aqueducts. Its scales are worth a fortune, if you can live long enough to take one.",
    boss: true,
    behaviors: { fight: { starts: "onSight" } },
    /* Its fireballs cost 12 mp: enough for six or so before it has to bite */
    baseStats: { level: 24, minFireDamage: 1, maxFireDamage: 2, fireResistance: 50, maxMp: 25 },
    biome: "waterway",
    materials: [{ line: "hide", chance: 8 }],
    abilities: { "1": "fireball3" },
    drops: [{ item: "wyrmScale", chance: 4 }, { item: "wyrmScaleWard" }],
  },
  orchid: {
    charClass: "rogue",
    profile: { race: "orchid", userName: "Orchid" },
    flavor:
      "One of the killer plants that overran Sergio's valley. Pretty from a distance, all teeth up close.",
    behaviors: { fight: { starts: "onSight" } },
    baseStats: { level: 9, earthResistance: 25, fireResistance: -15 },
    biome: "forest",
    drops: [{ item: "orchidFlower", chance: 4 }],
  },
  earthElemental: {
    charClass: "mage",
    profile: { race: "earthElemental", userName: "Earth Elemental" },
    flavor:
      "Living stone, woken deep in the mine. It moves slowly and hits like a falling ceiling.",
    boss: true,
    baseStats: {
      level: 16,
      minEarthDamage: 1,
      maxEarthDamage: 2,
      earthResistance: 50,
      fireResistance: 50,
      waterResistance: -50,
    },
    biome: "cave",
    materials: [{ line: "ore", chance: 2 }],
    drops: [
      { item: "ginseng", chance: 10 },
      { item: "leaves", chance: 4 },
    ],
    abilities: { "1": "quake" },
  },
  bigMomma: {
    charClass: "rogue",
    profile: { race: "orchid", userName: "Big Momma", scale: 3, tint: "0x8888FF" },
    flavor: "The mother of all killer plants. Every orchid in the valley sprouted from her roots.",
    boss: true,
    behaviors: { fight: { starts: "onSight" }, summon: { actor: "orchid", max: 2 } },
    baseStats: {
      level: 12,
      walkSpeed: 10,
      earthResistance: 50,
      fireResistance: -15,
      blockChance: 5,
    },
    biome: "forest",
    // Quake punishes standing in her roots; tackle catches anyone backing off to wait out her swings.
    abilities: { "1": "quake2", "2": "tackle" },
  },
  wolf: {
    charClass: "rogue",
    profile: { race: "wolf", userName: "Wolf", tint: "0xCCBBAA" },
    abilities: { "1": "tackle" },
    flavor:
      "Grey wolves hunt in packs across the peaks. Where you see one, the rest are already circling.",
    behaviors: { fight: { starts: "onSight" } },
    baseStats: { level: 26, walkSpeed: 20 },
    biome: "mountain",
    drops: [{ item: "wolfPelt", chance: 2 }],
  },
  whiteFang: {
    charClass: "rogue",
    profile: { race: "wolf", userName: "White Fang", scale: 1.5 },
    flavor:
      "The leader of the peak wolves. Bigger and faster than the rest, and never alone for long.",
    boss: true,
    behaviors: { fight: { starts: "onSight" }, summon: { actor: "wolf", max: 2 } },
    baseStats: { level: 34, walkSpeed: 20 },
    biome: "mountain",
    abilities: { "1": "stealth", "2": "tackle" },
    drops: [{ item: "wolfPelt", chance: 2 }],
  },
  bear: {
    charClass: "cleric",
    profile: { race: "bear", userName: "Bear", tint: "0xAA7744" },
    flavor: "A huge brown bear that wanders the forest edge. Never get between it and a beehive.",
    behaviors: { fight: { starts: "onSight" } },
    baseStats: { level: 28, walkSpeed: 10 },
    biome: "mountain",
    drops: [{ item: "bearSteak", chance: 3 }],
  },
  iceCrab: {
    charClass: "mage",
    profile: { race: "crab", userName: "Ice Crab", tint: "0x8899CC" },
    flavor:
      "A crab from the frozen shore. Its claws are cold enough to burn, and its shell turns most blades.",
    behaviors: { fight: { keepAway: true } },
    baseStats: { level: 23, waterResistance: 50 },
    biome: "mountain",
    abilities: { "1": "waterball", "2": "guard" },
    drops: [{ item: "iceCrabShell" }, { item: "iceCrabClaw", chance: 3 }],
  },
} as const satisfies Readonly<Record<string, ActorDefinition>>;
