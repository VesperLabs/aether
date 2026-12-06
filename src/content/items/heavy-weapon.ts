import type { Families } from "./gear-types";

/** Heavy hafted blades: axes, scythes and spears. */
export const heavyWeaponFamilies = {
  axe: {
    type: "weapon",
    material: "ingot",
    texture: "weapon-hatchet",
    stats: { attackDelay: 340, chargeTime: 760, minDamage: 1.32, maxDamage: 3.3 },
    requirements: { strength: 5 },
    tiers: [
      {
        key: "hatchet",
        name: "Hatchet",
        flavor: "A small axe for chopping wood, or whatever's in the way.",
      },
      {
        key: "tomahawk",
        name: "Tomahawk",
        flavor: "A light axe, balanced well enough to throw.",
        texture: "weapon-tomahawk",
      },
      {
        key: "cleaver",
        name: "Cleaver",
        flavor: "A butcher's blade, heavy and square.",
        texture: "weapon-cleaver",
      },
      {
        key: "francisca",
        name: "Francisca",
        flavor: "A throwing axe that splits shields before the charge.",
        texture: "weapon-cleaver",
      },
      {
        key: "bardiche",
        name: "Bardiche",
        flavor: "A long crescent blade on a pole.",
        texture: "weapon-cleaver",
      },
      {
        key: "labrys",
        name: "Labrys",
        flavor: "A double-headed axe as old as kings.",
        texture: "weapon-cleaver",
      },
    ],
  },
  scythe: {
    type: "weapon",
    material: "ingot",
    texture: "weapon-scythe",
    stats: { attackDelay: 340, chargeTime: 760, minDamage: 1.32, maxDamage: 3.3 },
    requirements: { dexterity: 5 },
    tiers: [
      { key: "scythe", name: "Scythe", flavor: "A farmer's tool that learned a second trade." },
      {
        key: "sickle",
        name: "Sickle",
        flavor: "A crescent blade for grain, and for things that bite.",
        texture: "weapon-sickle",
      },
      {
        key: "harvester",
        name: "Harvester",
        flavor: "A great reaping blade for the end of the season.",
        texture: "weapon-harvester",
      },
      {
        key: "kama",
        name: "Kama",
        flavor: "A short reaping blade, quick in the hand.",
        texture: "weapon-harvester",
      },
      {
        key: "fauchard",
        name: "Fauchard",
        flavor: "A curved blade on a pole, a scythe made for war.",
        texture: "weapon-harvester",
      },
      {
        key: "guisarme",
        name: "Guisarme",
        flavor: "A hooked polearm made to drag riders from the saddle.",
        texture: "weapon-harvester",
      },
    ],
  },
  spear: {
    type: "weapon",
    material: "ingot",
    texture: "weapon-spear",
    stats: { attackDelay: 450, chargeTime: 1000, minDamage: 1.6, maxDamage: 4 },
    requirements: { strength: 6 },
    tiers: [
      {
        key: "spear",
        name: "Spear",
        flavor: "Long reach, sharp point. Keeps trouble at arm's length.",
      },
      {
        key: "halberd",
        name: "Halberd",
        flavor: "An axe, a spike and a hook on one long pole.",
        texture: "weapon-halberd",
      },
      {
        key: "spetum",
        name: "Spetum",
        flavor: "A spear with two curved prongs to catch a blade.",
        texture: "weapon-spetum",
      },
      {
        key: "glaive",
        name: "Glaive",
        flavor: "A long blade on a pole, for sweeping cuts.",
        texture: "weapon-spetum",
      },
      {
        key: "partisan",
        name: "Partisan",
        flavor: "A broad spearhead with wings to catch a blade.",
        texture: "weapon-spetum",
      },
      {
        key: "trident",
        name: "Trident",
        flavor: "Three prongs that pin whatever they hit.",
        texture: "weapon-spetum",
      },
    ],
  },
} as const satisfies Families;
