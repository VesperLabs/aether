import type { Families, Uniques } from "./gear-types";

export const bowFamilies = {
  shortBow: {
    type: "bow",
    material: "wood",
    texture: "bow-shortBow",
    stats: { range: 4.5, attackDelay: 700, chargeTime: 900, minDamage: 1.2, maxDamage: 3 },
    requirements: { dexterity: 3 },
    tiers: [
      {
        key: "shortBow",
        name: "Short Bow",
        flavor: "A short bow, quick to draw and easy to carry.",
      },
      { key: "swiftBow", name: "Swift Bow", flavor: "A light bow strung for fast shots." },
      {
        key: "huntingBow",
        name: "Hunting Bow",
        flavor: "A hunter's bow, light and quick to draw.",
      },
      {
        key: "recurveBow",
        name: "Recurve Bow",
        flavor: "Its curved tips snap back for a faster arrow.",
      },
      {
        key: "compositeBow",
        name: "Composite Bow",
        flavor: "Wood, horn and sinew laminated into one hard bow.",
      },
      {
        key: "windBow",
        name: "Wind Bow",
        flavor: "A bow so light its arrows seem to ride the wind.",
      },
    ],
  },
  longBow: {
    type: "bow",
    material: "wood",
    texture: "bow-longBow",
    stats: { range: 7, attackDelay: 900, chargeTime: 1200, minDamage: 1.6, maxDamage: 4 },
    requirements: { dexterity: 3 },
    tiers: [
      { key: "longBow", name: "Long Bow", flavor: "A tall bow with a long reach." },
      {
        key: "greatBow",
        name: "Great Bow",
        flavor: "A huge bow. Few have the strength to draw it fully.",
      },
      {
        key: "warBow",
        name: "War Bow",
        flavor: "A heavy bow drawn for battle, not for deer.",
      },
      {
        key: "rangersBow",
        name: "Ranger's Bow",
        flavor: "A long bow made for shooting across valleys.",
      },
      {
        key: "heartwoodBow",
        name: "Heartwood Bow",
        flavor: "Carved from a tree's heart. It never warps.",
      },
      {
        key: "skyBow",
        name: "Sky Bow",
        flavor: "A bow with reach to the clouds.",
      },
    ],
  },
} as const satisfies Families;

export const bowUniques = {
  cruelBarb: {
    family: "longBow",
    tier: 1,
    name: "Cruel Barb",
    flavor: "Its arrows hook in and don't come out clean.",
    tint: "0x99EE66",
    mod: "venomous",
  },
  heartseeker: {
    family: "longBow",
    tier: 2,
    name: "Heartseeker",
    flavor: "Its arrows don't stop at the first heart they find.",
    tint: "0xEE6677",
    mod: "skewering",
  },
  stickyWicket: {
    family: "shortBow",
    tier: 2,
    name: "The Sticky Wicket",
    flavor: "A bow strung with something sticky. Nobody knows what.",
    texture: "bow-shortBow-metal",
    tint: "0x88CCCC",
    mod: "slowing",
  },
} as const satisfies Uniques<typeof bowFamilies>;
