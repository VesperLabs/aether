import type { Families, Uniques } from "./gear-types";

export const armorFamilies = {
  robe: {
    type: "armor",
    material: "cloth",
    texture: "armor-robe",
    stats: { defense: 3, maxMp: 2 },
    tiers: [
      {
        key: "linenRobe",
        name: "Linen Robe",
        flavor: "A plain linen robe. Every apprentice owns one.",
        tint: "0xFFDDCC",
      },
      {
        key: "silkRobe",
        name: "Silk Robe",
        flavor: "A silk robe that drapes well and moves better.",
        tint: "0xFFFFFF",
      },
      {
        key: "spellweaveRobe",
        name: "Spellweave Robe",
        flavor: "Woven with runes only half its owners can read.",
        texture: "armor-robe-wizard",
      },
      null,
      null,
      null,
    ],
  },
  coat: {
    type: "armor",
    material: "hide",
    texture: "armor-coat",
    stats: { defense: 4 },
    requirements: { dexterity: 2 },
    tiers: [
      {
        key: "rawhideCoat",
        name: "Rawhide Coat",
        flavor: "A rawhide coat, stiff until it's been rained on a few times.",
        tint: "0xFFDDCC",
      },
      {
        key: "leatherCoat",
        name: "Leather Coat",
        flavor: "Tough leather, worn soft by the road.",
        texture: "armor-coat-leather",
      },
      {
        key: "ghoulhideCoat",
        name: "Ghoulhide Coat",
        flavor: "A coat of ghoul hide. Tough, cold and slightly damp.",
        tint: "0x889988",
      },
      null,
      null,
      null,
    ],
  },
  "light-plate-armor": {
    type: "armor",
    material: "ingot",
    texture: "armor-plate-light",
    stats: { defense: 6 },
    requirements: { strength: 4 },
    tiers: [
      {
        key: "copperPlate",
        name: "Copper Light Plate",
        flavor: "Thin copper plates laced together. Turns green in the rain.",
        tint: "0xCC9966",
      },
      {
        key: "ironPlate",
        name: "Iron Light Plate",
        flavor: "Light iron plate for those who'd rather not be stabbed.",
        tint: "0xEEDDDD",
      },
      {
        key: "ochritePlate",
        name: "Ochrite Light Plate",
        flavor: "Light ochrite plate with a dull golden sheen. It stops a blade dead.",
        tint: "0xD8B868",
      },
      {
        key: "sanguitePlate",
        name: "Sanguite Plate",
        flavor: "Sanguite plate, red as a battle's end.",
        tint: "0xF07088",
      },
      {
        key: "mithrilPlate",
        name: "Mithril Plate",
        flavor: "Mithril plate, light as linen and harder than iron.",
        tint: "0x8CE4F4",
      },
      {
        key: "adamantPlate",
        name: "Adamant Plate",
        flavor: "Adamant plate. Wearing it feels like standing in a wall.",
        tint: "0xC880FF",
      },
    ],
  },
  "heavy-plate-armor": {
    type: "armor",
    material: "ingot",
    texture: "armor-plate",
    stats: { defense: 11 },
    requirements: { strength: 8 },
    tiers: [
      {
        key: "copperHeavyPlate",
        name: "Copper Heavy Plate",
        flavor: "Layered copper plate. Soft metal, but a lot of it.",
        tint: "0xCC9966",
      },
      {
        key: "ironHeavyPlate",
        name: "Iron Heavy Plate",
        flavor: "Full iron plate. Arrows just give up.",
        tint: "0xEEDDDD",
      },
      {
        key: "ochriteHeavyPlate",
        name: "Ochrite Heavy Plate",
        flavor: "Full ochrite plate. They'll hear you coming, and it won't help them.",
        tint: "0xD8B868",
      },
      {
        key: "sanguiteHeavyPlate",
        name: "Sanguite Heavy Plate",
        flavor: "Heavy sanguite plate, riveted thick at every joint.",
        tint: "0xF07088",
      },
      {
        key: "mithrilHeavyPlate",
        name: "Mithril Heavy Plate",
        flavor: "Heavy mithril plate that moves like it isn't there.",
        tint: "0x8CE4F4",
      },
      {
        key: "adamantHeavyPlate",
        name: "Adamant Heavy Plate",
        flavor: "Heavy adamant plate. Nothing gets through. Not even sound.",
        tint: "0xC880FF",
      },
    ],
  },
} as const satisfies Families;

export const armorUniques = {
  theMossmanProphecy: {
    family: "robe",
    tier: 1,
    name: "The Mossman Prophecy",
    flavor: "The moss on it grows into words no one has finished reading.",
    tint: "0x66AA66",
    mod: "mending",
  },
  couriersCamouflage: {
    family: "coat",
    tier: 1,
    name: "Courier's Camouflage",
    flavor: "The Courier was never late, and never seen.",
    tint: "0x66CCFF",
    mod: "elusive",
  },
  iceCrabShell: {
    family: "heavy-plate-armor",
    tier: 2,
    name: "The Ice Crab Shell",
    flavor: "Pried off an ice crab. It keeps you cool, and alive.",
    tint: "0x8899CC",
    mod: "enduring",
  },
  fateShroud: {
    family: "robe",
    tier: 3,
    name: "Fate Shroud",
    flavor: "Those who wear it say they already know how it ends.",
    texture: "armor-robe-wizard-white",
    tint: "0xFFDD55",
    mod: "fortunate",
  },
} as const satisfies Uniques<typeof armorFamilies>;
