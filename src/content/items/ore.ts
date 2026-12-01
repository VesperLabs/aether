import type { ItemRarityTable } from "./item-types";

/**
 * Raw ore, as monsters drop it and broken metal gear leaves it: a smith smelts it into the ingot
 * of its `tier` (see `smelting.ts`). Every grade recolours the one piece of ore art.
 */
export const oreItems = {
  common: {
    copperOre: {
      tier: 1,
      name: "Copper Ore",
      flavor: "Green-streaked rock. A smith can coax copper out of it.",
      base: "ore",
      slot: "stackable",
      texture: "stackable-ore-gold",
      recolor: ["#5a2a14", "#c8683a", "#ffd0a8"],
    },
    tinOre: {
      tier: 2,
      name: "Tin Ore",
      flavor: "Dull grey nuggets. Smelted with copper, it makes bronze.",
      base: "ore",
      slot: "stackable",
      texture: "stackable-ore-gold",
      recolor: ["#4a3414", "#b8862e", "#ffe6a0"],
    },
    ironOre: {
      tier: 3,
      name: "Iron Ore",
      flavor: "Rust-red and heavy for its size.",
      base: "ore",
      slot: "stackable",
      texture: "stackable-ore-gold",
      recolor: ["#2a2e34", "#7c848c", "#e6eaee"],
    },
    coalIronOre: {
      tier: 4,
      name: "Coal-Iron Ore",
      flavor: "Iron shot through with coal. Hot enough a fire turns it to steel.",
      base: "ore",
      slot: "stackable",
      texture: "stackable-ore-gold",
      recolor: ["#3a4450", "#a4b4c4", "#ffffff"],
    },
    mithrilOre: {
      tier: 5,
      name: "Mithril Ore",
      flavor: "It glitters blue even in the dark of the deep mines.",
      base: "ore",
      slot: "stackable",
      texture: "stackable-ore-gold",
      recolor: ["#1e4a5a", "#5cc4dc", "#e8ffff"],
    },
    adamantOre: {
      tier: 6,
      name: "Adamant Ore",
      flavor: "A pick rings off it. Only the hottest forge will take it.",
      base: "ore",
      slot: "stackable",
      texture: "stackable-ore-gold",
      recolor: ["#1e4a24", "#5cb064", "#e0ffd8"],
    },
  },
} as const satisfies ItemRarityTable;
