import type { FamilyName } from "./gear-data";
import type { UniqueDefinition } from "./gear-types";
import { sumMods, type ModName, type ScaledMod } from "./mods";

/** A piece of a set: a unique without its own tier, since every piece sits in the set's. */
type SetPiece = Omit<UniqueDefinition<FamilyName>, "tier">;

/**
 * Gear made to be worn together. Every piece sits in the set's one tier, has 4 slots and its
 * own fixed mod. Its bonuses are keyed by how many pieces must be worn: each one reached adds its
 * mods, scaled by the same tier, on top of the ones before it.
 */
interface ItemSetDefinition {
  readonly name: string;
  readonly tier: number;
  readonly bonuses: Readonly<Record<number, readonly ModName[]>>;
  readonly pieces: Readonly<Record<string, SetPiece>>;
}

export const itemSetList = {
  chets: {
    name: "Chet's Leisureware",
    tier: 1,
    bonuses: { 3: ["vital", "mending", "swift", "fortunate"] },
    pieces: {
      chetsPurpleShirt: {
        family: "robe",
        name: "Chet's Purple Shirt",
        flavor: "Chet's lucky shirt. He's never lost a game in it.",
        tint: "0x8800FF",
        mod: "vital",
      },
      chetsNeonKicks: {
        family: "boots",
        name: "Chet's Neon Kicks",
        flavor: "So bright the monsters see you coming. Chet doesn't care.",
        tint: "0x00FF00",
        mod: "swift",
      },
      chetsChampions: {
        family: "pants",
        name: "Chet's Champions",
        flavor: "Chet's championship shorts. The stains are trophies.",
        tint: "0x6666DD",
        mod: "mending",
      },
    },
  },
  cids: {
    name: "El Cid's Swords",
    tier: 2,
    bonuses: { 2: ["precise", "blocking", "bleeding"] },
    pieces: {
      tizona: {
        family: "sword",
        name: "Tizona",
        flavor: "Twin of Colada. Its bearer was never beaten by a single foe.",
        texture: "weapon-sword-tizona",
        mod: "precise",
      },
      colada: {
        family: "sword",
        name: "Colada",
        flavor: "Twin of Tizona. The pair cut cleaner together.",
        texture: "weapon-sword-colada",
        mod: "blocking",
      },
    },
  },
  crab: {
    name: "Crustacean Chic",
    tier: 1,
    bonuses: { 3: ["tideWard", "sturdy"], 5: ["mending", "regenerating"] },
    pieces: {
      crabHat: {
        family: "cap",
        name: "Crab Hat",
        flavor: "The Crab Warden's colours. Trista would approve.",
        texture: "helmet-crab",
        mod: "sturdy",
        exclusive: true,
      },
      crabWalkers: {
        family: "boots",
        name: "Crab Walkers",
        flavor: "Walk sideways with pride. Trista wears a pair herself.",
        tint: "0xFF6600",
        mod: "tideWard",
        exclusive: true,
      },
      crabCarapace: {
        family: "heavy-plate-armor",
        name: "Crab Carapace",
        flavor: "A whole shell, moulted on the beach and worn by someone braver than the crab.",
        tint: "0xFF6600",
        mod: "sturdy",
        exclusive: true,
      },
      crabPincers: {
        family: "bracers",
        name: "Crab Pincers",
        flavor: "They still snap shut on their own now and then. Mind your fingers.",
        tint: "0xFF6600",
        mod: "strong",
        exclusive: true,
      },
      crabLegs: {
        family: "pants",
        name: "Crab Legs",
        flavor: "Hinged at every joint, so they only really walk sideways.",
        tint: "0xFF6600",
        mod: "lucky",
        exclusive: true,
      },
    },
  },
  hawkwings: {
    name: "Hawkwing's Plumage",
    tier: 1,
    bonuses: { 3: ["agile", "evasive"], 5: ["swift", "elusive"] },
    pieces: {
      hawkwingsPincher: {
        family: "scythe",
        name: "Hawkwing's Pincher",
        flavor: "Hawkwing's claw-blade, for catching what tries to fly away.",
        tint: "0x99CC66",
        mod: "earthen",
      },
      hawkwingsHood: {
        family: "hood",
        name: "Hawkwing's Hood",
        flavor: "Hawkwing's hood, feathered to break the wind.",
        tint: "0x99CC66",
        mod: "stoneWard",
      },
      hawkwingsMail: {
        family: "light-plate-armor",
        name: "Hawkwing's Mail",
        flavor: "Plates laid like feathers, so it bends where a wing would.",
        tint: "0x99CC66",
        mod: "evasive",
      },
      hawkwingsTalon: {
        family: "emeraldRing",
        name: "Hawkwing's Talon",
        flavor: "A hooked ring. Hawkwing never once dropped what it caught.",
        tint: "0x99CC66",
        mod: "precise",
      },
      hawkwingsEye: {
        family: "emeraldAmulet",
        name: "Hawkwing's Eye",
        flavor: "A green stone that sees a mouse from a mile up, or so Hawkwing swore.",
        tint: "0x99CC66",
        mod: "agile",
      },
    },
  },
  timmys: {
    name: "Timmy's Sofa Cache",
    tier: 2,
    bonuses: { 2: ["lucky", "precise", "frenzied"] },
    pieces: {
      timmysSignet: {
        family: "ring",
        name: "Timmy's Signet",
        flavor: "Timmy's signet. He stamped it on everything he owned.",
        texture: "ring-silver-sapphire",
        mod: "strong",
      },
      timmysChain: {
        family: "amulet",
        name: "Timmy's Chain",
        flavor: "Timmy's chain, matched to his signet.",
        mod: "sanguine",
      },
    },
  },
  /* Placeholder name until the starter town's own lore has a fitting order. Tier 1 is copper:
   * every piece is tinted verdigris, copper aged green, handed down squire to squire */
  squires: {
    name: "Squire's Oath",
    tier: 1,
    bonuses: { 3: ["sturdy", "strong"], 5: ["vital", "enduring"] },
    pieces: {
      squiresBlade: {
        family: "sword",
        name: "Squire's Blade",
        flavor: "Handed to every squire on the day they swear. Most never see it dulled.",
        tint: "0x9FD6BC",
        mod: "sharp",
      },
      squiresHelm: {
        family: "armet",
        name: "Squire's Helm",
        flavor: "Dented on purpose, so the new ones learn to keep their heads down.",
        tint: "0x9FD6BC",
        mod: "sturdy",
      },
      squiresGrips: {
        family: "gauntlets",
        name: "Squire's Grips",
        flavor: "Worn smooth where a thousand hands held the reins.",
        tint: "0x9FD6BC",
        mod: "strong",
      },
      squiresGreaves: {
        family: "greaves",
        name: "Squire's Greaves",
        flavor: "For running errands, mostly. Sometimes for running away.",
        tint: "0x9FD6BC",
        mod: "swift",
      },
      squiresBuckler: {
        family: "roundShield",
        name: "Squire's Buckler",
        flavor: "Painted with an oath nobody can quite read any more.",
        tint: "0x9FD6BC",
        mod: "blocking",
      },
    },
  },
  chickpeas: {
    name: "Chickpea's Night Prowl",
    tier: 1,
    bonuses: { 2: ["agile", "evasive"], 3: ["swift", "lucky"] },
    pieces: {
      chickpeasClaws: {
        family: "fist",
        name: "Chickpea's Claws",
        flavor: "Sharpened on every chair leg in Willowbrook. Nobody could prove it was her.",
        recolor: ["#0e0c12", "#35303e", "#8e8a9a"],
        mod: "precise",
      },
      chickpeasCatnipSack: {
        family: "bag",
        name: "Chickpea's Catnip Sack",
        flavor: "Smells faintly of catnip. Every cat in town now follows you a little too closely.",
        recolor: ["#1c3016", "#5c9a3e", "#d8f4a8"],
        exclusive: true,
      },
      chickpeasSpectacles: {
        family: "glasses",
        name: "Chickpea's Spectacles",
        flavor:
          "Round little lenses for seeing in the dark, which she could already do. She likes the look.",
        recolor: ["#0e0c12", "#35303e", "#a8d8a0"],
        mod: "precise",
      },
    },
  },
} as const satisfies Readonly<Record<string, ItemSetDefinition>>;

type ItemSetName = keyof typeof itemSetList;

export type SetPieceKey = {
  [S in ItemSetName]: keyof (typeof itemSetList)[S]["pieces"];
}[ItemSetName];

/**
 * How much harder a set bonus's stats hit than the same mods on a piece: as though at this many
 * times the set's tier. Its procs stay at the set's tier, as every item's buffs do.
 */
const SET_BONUS_POWER = 2;

/** A set bonus's mods: stats as though at `SET_BONUS_POWER` times the tier, procs at the tier. */
function scaleSetMods(names: readonly ModName[], tier: number): ScaledMod {
  const { stats, percentStats } = sumMods(names, tier * SET_BONUS_POWER);
  return { stats, percentStats, triggers: sumMods(names, tier).triggers };
}

/** One of a set's bonuses: how many pieces it needs, and its mods at the set's tier. */
interface SetBonusTier extends ScaledMod {
  pieces: number;
}

/** A set's bonuses: its name, how many pieces it has, and each bonus, fewest pieces first. */
export interface SetBonus {
  name: string;
  pieces: number;
  tiers: SetBonusTier[];
}

export function getSetBonus(setName: string): SetBonus | undefined {
  const set: ItemSetDefinition | undefined = itemSetList[setName as ItemSetName];
  if (!set) return undefined;
  return {
    name: set.name,
    pieces: Object.keys(set.pieces).length,
    tiers: Object.entries(set.bonuses)
      .map(([pieces, mods]) => ({ pieces: Number(pieces), ...scaleSetMods(mods, set.tier) }))
      .sort((a, b) => a.pieces - b.pieces),
  };
}

/** Every bonus a set gives with `worn` of its pieces on, added up. */
export function reachedSetBonus(setName: string, worn: number): ScaledMod {
  const mods: ModName[] = [];
  const set: ItemSetDefinition | undefined = itemSetList[setName as ItemSetName];
  for (const [pieces, names] of Object.entries(set?.bonuses ?? {})) {
    if (worn >= Number(pieces)) mods.push(...names);
  }
  return scaleSetMods(mods, set?.tier ?? 1);
}
