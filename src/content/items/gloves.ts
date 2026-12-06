import type { Families, Uniques } from "./gear-types";

export const glovesFamilies = {
  gloves: {
    type: "gloves",
    material: "cloth",
    texture: "gloves-cloth",
    stats: { defense: 2 },
    tiers: [
      {
        key: "linenGloves",
        name: "Linen Gloves",
        flavor: "Plain linen gloves for blister-free hands.",
        tint: "0xFFDDCC",
      },
      {
        key: "silkGloves",
        name: "Silk Gloves",
        flavor: "Silk gloves for a lighter touch.",
        tint: "0xFFFFFF",
      },
      {
        key: "spellweaveGloves",
        name: "Spellweave Gloves",
        flavor: "Gloves woven to keep spell-sparks off the fingers.",
        tint: "0x666699",
      },
      {
        key: "shadowsilkGloves",
        name: "Shadowsilk Gloves",
        flavor: "Shadowsilk gloves that leave no prints.",
        tint: "0xA8A8C8",
      },
      {
        key: "moonweaveGloves",
        name: "Moonweave Gloves",
        flavor: "Moonweave gloves, light as a breath.",
        tint: "0xC8DCF8",
      },
      {
        key: "starweaveGloves",
        name: "Starweave Gloves",
        flavor: "Starweave gloves that spark at the fingertips.",
        tint: "0xF0DC80",
      },
    ],
  },
  bracers: {
    type: "gloves",
    material: "hide",
    texture: "gloves-bracers",
    stats: { defense: 3 },
    requirements: { dexterity: 2 },
    tiers: [
      {
        key: "rawhideBracers",
        name: "Rawhide Bracers",
        flavor: "Rawhide wraps for the wrists.",
        tint: "0xFFDDCC",
      },
      {
        key: "leatherBracers",
        name: "Leather Bracers",
        flavor: "Leather bracers to turn a glancing blow.",
        tint: "0xAA7744",
      },
      {
        key: "ghoulhideBracers",
        name: "Ghoulhide Bracers",
        flavor: "Ghoul-hide bracers. They grip back.",
        tint: "0x889988",
      },
      {
        key: "drakehideBracers",
        name: "Drakehide Bracers",
        flavor: "Drakehide bracers, warm and scaled.",
        tint: "0xF09070",
      },
      {
        key: "wyrmhideBracers",
        name: "Wyrmhide Bracers",
        flavor: "Wyrmhide bracers that turn a blade like steel.",
        tint: "0x80D8A8",
      },
      {
        key: "titanhideBracers",
        name: "Titanhide Bracers",
        flavor: "Titanhide bracers. A sword just bounces.",
        tint: "0xD8CCBC",
      },
    ],
  },
  gauntlets: {
    type: "gloves",
    material: "ingot",
    texture: "gloves-plate",
    stats: { defense: 4 },
    requirements: { strength: 6 },
    tiers: [
      {
        key: "copperGauntlets",
        name: "Copper Gauntlets",
        flavor: "Copper plates riveted over the knuckles.",
        tint: "0xCC9966",
      },
      {
        key: "ironGauntlets",
        name: "Iron Gauntlets",
        flavor: "Iron gauntlets that turn a fist into a hammer.",
        tint: "0xEEDDDD",
      },
      {
        key: "ochriteGauntlets",
        name: "Ochrite Gauntlets",
        flavor: "Ochrite gauntlets, hard enough to catch a sword.",
        tint: "0xD8B868",
      },
      {
        key: "sanguiteGauntlets",
        name: "Sanguite Gauntlets",
        flavor: "Sanguite gauntlets with knuckles like spikes.",
        tint: "0xF07088",
      },
      {
        key: "mithrilGauntlets",
        name: "Mithril Gauntlets",
        flavor: "Mithril gauntlets fine enough to thread a needle.",
        tint: "0x8CE4F4",
      },
      {
        key: "adamantGauntlets",
        name: "Adamant Gauntlets",
        flavor: "Adamant gauntlets that can crush a stone.",
        tint: "0xC880FF",
      },
    ],
  },
} as const satisfies Families;

export const glovesUniques = {
  flamingFinger: {
    family: "gloves",
    tier: 1,
    name: "The Flaming Finger",
    flavor: "One finger is always lit. Handy for campfires.",
    tint: "0xFF4400",
    mod: "blazing",
  },
  aeryMitts: {
    family: "gloves",
    tier: 2,
    name: "Aery Mitts",
    flavor: "Light as air. Your hands feel like they could float off.",
    texture: "gloves-fur",
    tint: "0x66CCFF",
    mod: "tidal",
  },
} as const satisfies Uniques<typeof glovesFamilies>;
