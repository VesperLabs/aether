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
        key: "flatBow",
        name: "Flat Bow",
        flavor: "A bow with flat, wide limbs. Simple and sure.",
      },
      {
        key: "selfBow",
        name: "Self Bow",
        flavor: "Carved from a single stave, the way bows were first made.",
      },
      {
        key: "recurveBow",
        name: "Recurve Bow",
        flavor: "Its curved tips snap back for a faster arrow.",
      },
      {
        key: "horseBow",
        name: "Horse Bow",
        flavor: "A short, stiff bow made to shoot from the saddle.",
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
        key: "hornBow",
        name: "Horn Bow",
        flavor: "Horn and sinew laid on wood for a fierce draw.",
      },
      {
        key: "yumi",
        name: "Yumi",
        flavor: "A tall, lopsided bow gripped below the middle.",
      },
      {
        key: "daikyu",
        name: "Daikyu",
        flavor: "The great bow of the east, taller than its archer.",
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
