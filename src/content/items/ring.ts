import type { Families, Uniques } from "./gear-types";

/**
 * Rings, made by a jeweller: the family is the stone, which sets the stat, and the tier the
 * bar it is set in. Plain bands give a little of everything.
 */
export const ringFamilies = {
  ring: {
    type: "ring",
    material: "bar",
    crafted: true,
    texture: "ring-silver-plain",
    stats: { strength: 1, dexterity: 1, intelligence: 1, vitality: 1 },
    tiers: [
      {
        key: "silverRing",
        name: "Silver Ring",
        flavor: "A plain silver band.",
        texture: "ring-silver-plain",
      },
      {
        key: "goldRing",
        name: "Gold Ring",
        flavor: "A plain gold band.",
        texture: "ring-gold-plain",
      },
      {
        key: "platinumRing",
        name: "Platinum Ring",
        flavor: "A plain platinum band.",
        texture: "ring-platinum-plain",
      },
      null,
      null,
      null,
    ],
  },
  rubyRing: {
    type: "ring",
    material: "bar",
    crafted: true,
    texture: "ring-silver-ruby",
    stats: { vitality: 4 },
    tiers: [
      {
        key: "silverRubyRing",
        name: "Silver Ruby Ring",
        flavor: "A ruby set in silver.",
        texture: "ring-silver-ruby",
      },
      {
        key: "goldRubyRing",
        name: "Gold Ruby Ring",
        flavor: "A ruby set in gold.",
        texture: "ring-gold-ruby",
      },
      {
        key: "platinumRubyRing",
        name: "Platinum Ruby Ring",
        flavor: "A ruby set in platinum.",
        texture: "ring-platinum-ruby",
      },
      null,
      null,
      null,
    ],
  },
  sapphireRing: {
    type: "ring",
    material: "bar",
    crafted: true,
    texture: "ring-silver-sapphire",
    stats: { intelligence: 4 },
    tiers: [
      {
        key: "silverSapphireRing",
        name: "Silver Sapphire Ring",
        flavor: "A sapphire set in silver.",
        texture: "ring-silver-sapphire",
      },
      {
        key: "goldSapphireRing",
        name: "Gold Sapphire Ring",
        flavor: "A sapphire set in gold.",
        texture: "ring-gold-sapphire",
      },
      {
        key: "platinumSapphireRing",
        name: "Platinum Sapphire Ring",
        flavor: "A sapphire set in platinum.",
        texture: "ring-platinum-sapphire",
      },
      null,
      null,
      null,
    ],
  },
  emeraldRing: {
    type: "ring",
    material: "bar",
    crafted: true,
    texture: "ring-silver-emerald",
    stats: { dexterity: 4 },
    tiers: [
      {
        key: "silverEmeraldRing",
        name: "Silver Emerald Ring",
        flavor: "An emerald set in silver.",
        texture: "ring-silver-emerald",
      },
      {
        key: "goldEmeraldRing",
        name: "Gold Emerald Ring",
        flavor: "An emerald set in gold.",
        texture: "ring-gold-emerald",
      },
      {
        key: "platinumEmeraldRing",
        name: "Platinum Emerald Ring",
        flavor: "An emerald set in platinum.",
        texture: "ring-platinum-emerald",
      },
      null,
      null,
      null,
    ],
  },
  topazRing: {
    type: "ring",
    material: "bar",
    crafted: true,
    texture: "ring-silver-topaz",
    stats: { magicFind: 4 },
    tiers: [
      {
        key: "silverTopazRing",
        name: "Silver Topaz Ring",
        flavor: "A topaz set in silver.",
        texture: "ring-silver-topaz",
      },
      {
        key: "goldTopazRing",
        name: "Gold Topaz Ring",
        flavor: "A topaz set in gold.",
        texture: "ring-gold-topaz",
      },
      {
        key: "platinumTopazRing",
        name: "Platinum Topaz Ring",
        flavor: "A topaz set in platinum.",
        texture: "ring-platinum-topaz",
      },
      null,
      null,
      null,
    ],
  },
  amethystRing: {
    type: "ring",
    material: "bar",
    crafted: true,
    texture: "ring-silver-amethyst",
    stats: { strength: 4 },
    tiers: [
      {
        key: "silverAmethystRing",
        name: "Silver Amethyst Ring",
        flavor: "An amethyst set in silver.",
        texture: "ring-silver-amethyst",
      },
      {
        key: "goldAmethystRing",
        name: "Gold Amethyst Ring",
        flavor: "An amethyst set in gold.",
        texture: "ring-gold-amethyst",
      },
      {
        key: "platinumAmethystRing",
        name: "Platinum Amethyst Ring",
        flavor: "An amethyst set in platinum.",
        texture: "ring-platinum-amethyst",
      },
      null,
      null,
      null,
    ],
  },
  diamondRing: {
    type: "ring",
    material: "bar",
    crafted: true,
    texture: "ring-silver-diamond",
    stats: {
      strength: 2,
      dexterity: 2,
      intelligence: 2,
      vitality: 2,
      fireResistance: 2,
      waterResistance: 2,
      lightResistance: 2,
      earthResistance: 2,
    },
    tiers: [
      {
        key: "silverDiamondRing",
        name: "Silver Diamond Ring",
        flavor: "A diamond set in silver.",
        texture: "ring-silver-diamond",
      },
      {
        key: "goldDiamondRing",
        name: "Gold Diamond Ring",
        flavor: "A diamond set in gold.",
        texture: "ring-gold-diamond",
      },
      {
        key: "platinumDiamondRing",
        name: "Platinum Diamond Ring",
        flavor: "A diamond set in platinum.",
        texture: "ring-platinum-diamond",
      },
      null,
      null,
      null,
    ],
  },
} as const satisfies Families;

export const ringUniques = {
  bloodMusic: {
    family: "rubyRing",
    tier: 2,
    name: "Blood Music",
    flavor: "Listen closely and it hums along with your heartbeat.",
    texture: "ring-silver-ruby",
    mod: "sanguine",
  },
  theLunarHalo: {
    family: "sapphireRing",
    tier: 1,
    name: "The Lunar Halo",
    flavor: "Glows faintly under a full moon.",
    texture: "ring-silver-sapphire",
    mod: "lunar",
  },
} as const satisfies Uniques<typeof ringFamilies>;
