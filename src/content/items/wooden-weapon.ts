import type { Families } from "./gear-types";

/** Weapons carved from wood: wands, staves and clubs. */
export const woodenWeaponFamilies = {
  wand: {
    type: "weapon",
    material: "wood",
    texture: "weapon-wand-stick",
    stats: { attackDelay: 180, chargeTime: 500, spellPower: 3 },
    requirements: { intelligence: 3 },
    tiers: [
      { key: "wand", name: "Wand", flavor: "A slim stick that hums with a little stored magic." },
      {
        key: "rod",
        name: "Rod",
        flavor: "A rod of carved wood for focusing simple spells.",
        texture: "weapon-wand-ball",
      },
      {
        key: "baton",
        name: "Baton",
        flavor: "A short, hard rod. Good for keeping order.",
        texture: "weapon-wand-clover",
      },
      {
        key: "ferule",
        name: "Ferule",
        flavor: "A flat rod once used to keep pupils in line. It still teaches.",
        texture: "weapon-wand-clover",
      },
      {
        key: "verge",
        name: "Verge",
        flavor: "A rod of office. Spells listen to whoever holds it.",
        texture: "weapon-wand-clover",
      },
      {
        key: "caduceus",
        name: "Caduceus",
        flavor: "A winged rod twined with two serpents.",
        texture: "weapon-wand-clover",
      },
    ],
  },
  staff: {
    type: "weapon",
    material: "wood",
    texture: "weapon-staff-oak",
    stats: { minDamage: 0.8, maxDamage: 2, attackDelay: 360, chargeTime: 810, spellPower: 2 },
    requirements: { vitality: 3 },
    tiers: [
      {
        key: "staff",
        name: "Staff",
        flavor: "A long walking staff, sturdy enough to crack a skull.",
      },
      {
        key: "scepter",
        name: "Scepter",
        flavor: "A weighted scepter. Half symbol of office, half mace.",
        texture: "weapon-staff-metal",
        tint: "0xFFEEAA",
      },
      {
        key: "decanter",
        name: "Decanter",
        flavor: "A mage's flask of bottled power. Don't drink it.",
        texture: "weapon-staff-decanter",
      },
      {
        key: "censer",
        name: "Censer",
        flavor: "A swinging burner whose smoke carries a spell where it drifts.",
        texture: "weapon-staff-decanter",
      },
      {
        key: "reliquary",
        name: "Reliquary",
        flavor: "A sealed case on a staff, holding a relic older than the kingdom.",
        texture: "weapon-staff-decanter",
      },
      {
        key: "crosier",
        name: "Crosier",
        flavor: "A bishop's hooked staff, heavy with old blessings.",
        texture: "weapon-staff-decanter",
      },
    ],
  },
  club: {
    type: "weapon",
    material: "wood",
    texture: "weapon-club",
    stats: { attackDelay: 420, chargeTime: 940, minDamage: 1.72, maxDamage: 4.3 },
    requirements: { strength: 5 },
    tiers: [
      { key: "club", name: "Club", flavor: "A heavy stick. The oldest weapon there is." },
      {
        key: "cudgel",
        name: "Cudgel",
        flavor: "A knotted club, thicker and meaner than most.",
        texture: "weapon-cudgel",
      },
      {
        key: "hammer",
        name: "Hammer",
        flavor: "A war hammer. Dents armour, and whoever's inside it.",
        texture: "weapon-hammer",
      },
      {
        key: "mace",
        name: "Mace",
        flavor: "A flanged head on a stout haft. Armour doesn't help.",
        texture: "weapon-hammer",
      },
      {
        key: "morningStar",
        name: "Morning Star",
        flavor: "A spiked ball on a handle. Good morning.",
        texture: "weapon-hammer",
      },
      {
        key: "maul",
        name: "Maul",
        flavor: "A great two-handed hammer that flattens what it hits.",
        texture: "weapon-hammer",
      },
    ],
  },
} as const satisfies Families;
