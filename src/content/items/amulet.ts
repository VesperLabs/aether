import type { Families, Uniques } from "./gear-types";

/**
 * Amulets, made by a jeweller: the family is the stone, which sets the stat, and the tier the
 * bar it is set in. Plain chains give a little of everything.
 */
export const amuletFamilies = {
  amulet: {
    type: "amulet",
    material: "bar",
    crafted: true,
    texture: "amulet-silver-plain",
    stats: { strength: 1, dexterity: 1, intelligence: 1, vitality: 1 },
    tiers: [
      {
        key: "silverAmulet",
        name: "Silver Amulet",
        flavor: "A plain silver chain.",
        texture: "amulet-silver-plain",
      },
      {
        key: "goldAmulet",
        name: "Gold Amulet",
        flavor: "A plain gold chain.",
        texture: "amulet-gold-plain",
      },
      {
        key: "platinumAmulet",
        name: "Platinum Amulet",
        flavor: "A plain platinum chain.",
        texture: "amulet-platinum-plain",
      },
      null,
      null,
      null,
    ],
  },
  rubyAmulet: {
    type: "amulet",
    material: "bar",
    crafted: true,
    texture: "amulet-silver-ruby",
    stats: { vitality: 4 },
    tiers: [
      {
        key: "silverRubyAmulet",
        name: "Silver Ruby Amulet",
        flavor: "A ruby hung on a silver chain.",
        texture: "amulet-silver-ruby",
      },
      {
        key: "goldRubyAmulet",
        name: "Gold Ruby Amulet",
        flavor: "A ruby hung on a gold chain.",
        texture: "amulet-gold-ruby",
      },
      {
        key: "platinumRubyAmulet",
        name: "Platinum Ruby Amulet",
        flavor: "A ruby hung on a platinum chain.",
        texture: "amulet-platinum-ruby",
      },
      null,
      null,
      null,
    ],
  },
  sapphireAmulet: {
    type: "amulet",
    material: "bar",
    crafted: true,
    texture: "amulet-silver-sapphire",
    stats: { intelligence: 4 },
    tiers: [
      {
        key: "silverSapphireAmulet",
        name: "Silver Sapphire Amulet",
        flavor: "A sapphire hung on a silver chain.",
        texture: "amulet-silver-sapphire",
      },
      {
        key: "goldSapphireAmulet",
        name: "Gold Sapphire Amulet",
        flavor: "A sapphire hung on a gold chain.",
        texture: "amulet-gold-sapphire",
      },
      {
        key: "platinumSapphireAmulet",
        name: "Platinum Sapphire Amulet",
        flavor: "A sapphire hung on a platinum chain.",
        texture: "amulet-platinum-sapphire",
      },
      null,
      null,
      null,
    ],
  },
  emeraldAmulet: {
    type: "amulet",
    material: "bar",
    crafted: true,
    texture: "amulet-silver-emerald",
    stats: { dexterity: 4 },
    tiers: [
      {
        key: "silverEmeraldAmulet",
        name: "Silver Emerald Amulet",
        flavor: "An emerald hung on a silver chain.",
        texture: "amulet-silver-emerald",
      },
      {
        key: "goldEmeraldAmulet",
        name: "Gold Emerald Amulet",
        flavor: "An emerald hung on a gold chain.",
        texture: "amulet-gold-emerald",
      },
      {
        key: "platinumEmeraldAmulet",
        name: "Platinum Emerald Amulet",
        flavor: "An emerald hung on a platinum chain.",
        texture: "amulet-platinum-emerald",
      },
      null,
      null,
      null,
    ],
  },
  topazAmulet: {
    type: "amulet",
    material: "bar",
    crafted: true,
    texture: "amulet-silver-topaz",
    stats: { magicFind: 4 },
    tiers: [
      {
        key: "silverTopazAmulet",
        name: "Silver Topaz Amulet",
        flavor: "A topaz hung on a silver chain.",
        texture: "amulet-silver-topaz",
      },
      {
        key: "goldTopazAmulet",
        name: "Gold Topaz Amulet",
        flavor: "A topaz hung on a gold chain.",
        texture: "amulet-gold-topaz",
      },
      {
        key: "platinumTopazAmulet",
        name: "Platinum Topaz Amulet",
        flavor: "A topaz hung on a platinum chain.",
        texture: "amulet-platinum-topaz",
      },
      null,
      null,
      null,
    ],
  },
  amethystAmulet: {
    type: "amulet",
    material: "bar",
    crafted: true,
    texture: "amulet-silver-amethyst",
    stats: { strength: 4 },
    tiers: [
      {
        key: "silverAmethystAmulet",
        name: "Silver Amethyst Amulet",
        flavor: "An amethyst hung on a silver chain.",
        texture: "amulet-silver-amethyst",
      },
      {
        key: "goldAmethystAmulet",
        name: "Gold Amethyst Amulet",
        flavor: "An amethyst hung on a gold chain.",
        texture: "amulet-gold-amethyst",
      },
      {
        key: "platinumAmethystAmulet",
        name: "Platinum Amethyst Amulet",
        flavor: "An amethyst hung on a platinum chain.",
        texture: "amulet-platinum-amethyst",
      },
      null,
      null,
      null,
    ],
  },
  diamondAmulet: {
    type: "amulet",
    material: "bar",
    crafted: true,
    texture: "amulet-silver-diamond",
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
        key: "silverDiamondAmulet",
        name: "Silver Diamond Amulet",
        flavor: "A diamond hung on a silver chain.",
        texture: "amulet-silver-diamond",
      },
      {
        key: "goldDiamondAmulet",
        name: "Gold Diamond Amulet",
        flavor: "A diamond hung on a gold chain.",
        texture: "amulet-gold-diamond",
      },
      {
        key: "platinumDiamondAmulet",
        name: "Platinum Diamond Amulet",
        flavor: "A diamond hung on a platinum chain.",
        texture: "amulet-platinum-diamond",
      },
      null,
      null,
      null,
    ],
  },
} as const satisfies Families;

export const amuletUniques = {
  forestBeads: {
    family: "amulet",
    tier: 1,
    name: "The Forest Beads",
    flavor: "Seeds from the oldest trees, strung by Tudwick.",
    texture: "amulet-beads-green",
    mod: "vital",
  },
} as const satisfies Uniques<typeof amuletFamilies>;
