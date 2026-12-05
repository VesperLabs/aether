import type { Families, Uniques } from "./gear-types";

export const bootsFamilies = {
  boots: {
    type: "boots",
    material: "hide",
    texture: "boots-cloth",
    stats: { walkSpeed: 5, defense: 2 },
    tiers: [
      {
        key: "rawhideBoots",
        name: "Rawhide Boots",
        flavor: "Soft rawhide boots, quiet on the floorboards.",
        tint: "0xFFDDCC",
      },
      {
        key: "leatherBoots",
        name: "Leather Boots",
        flavor: "Good leather boots, broken in on many roads.",
        tint: "0xAA7744",
      },
      {
        key: "ghoulhideBoots",
        name: "Ghoulhide Boots",
        flavor: "Ghoul-hide boots. Nothing follows your tracks.",
        tint: "0x889988",
      },
      {
        key: "drakehideBoots",
        name: "Drakehide Boots",
        flavor: "Drakehide boots that walk through embers.",
        tint: "0xF09070",
      },
      {
        key: "wyrmhideBoots",
        name: "Wyrmhide Boots",
        flavor: "Wyrmhide boots, light and silent on stone.",
        tint: "0x80D8A8",
      },
      {
        key: "titanhideBoots",
        name: "Titanhide Boots",
        flavor: "Titanhide boots. The ground notices you.",
        tint: "0xD8CCBC",
      },
    ],
  },
  greaves: {
    type: "boots",
    material: "ingot",
    texture: "boots-plate",
    stats: { walkSpeed: 5, defense: 4 },
    requirements: { strength: 6 },
    tiers: [
      {
        key: "copperGreaves",
        name: "Copper Greaves",
        flavor: "Copper shin guards for kicking through the brush.",
        tint: "0xCC9966",
      },
      {
        key: "ironGreaves",
        name: "Iron Greaves",
        flavor: "Iron greaves, heavy enough to anchor you in place.",
        tint: "0xEEDDDD",
      },
      {
        key: "ochriteGreaves",
        name: "Ochrite Greaves",
        flavor: "Ochrite greaves, the colour of old straw and twice as stubborn.",
        tint: "0xD8B868",
      },
      {
        key: "sanguiteGreaves",
        name: "Sanguite Greaves",
        flavor: "Sanguite greaves that clank like a war drum.",
        tint: "0xF07088",
      },
      {
        key: "mithrilGreaves",
        name: "Mithril Greaves",
        flavor: "Mithril greaves light enough to run in.",
        tint: "0x8CE4F4",
      },
      {
        key: "adamantGreaves",
        name: "Adamant Greaves",
        flavor: "Adamant greaves. Kick a door and it stays kicked.",
        tint: "0xC880FF",
      },
    ],
  },
} as const satisfies Families;

export const bootsUniques = {
  chickenFeet: {
    family: "boots",
    tier: 2,
    name: "Chicken Feet",
    flavor: "They really are chicken feet. You will run faster.",
    texture: "boots-wings",
    tint: "0xFFFF00",
    mod: "swift",
  },
  galeStriders: {
    family: "boots",
    tier: 1,
    name: "Gale Striders",
    flavor: "Boots stitched from a storm's hem. Your feet barely touch the ground.",
    texture: "boots-wings",
    tint: "0x88DDFF",
    mod: "galeborne",
    exclusive: true,
  },
} as const satisfies Uniques<typeof bootsFamilies>;
