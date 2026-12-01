import { describe, expect, it } from "vitest";
import { ItemBuilder, PREVIEW_DICE } from "@/content";
import { planSmelt, smeltOre } from "./smelt";
import type { InventoryItem, InventoryState } from "./types";

const build = (key: string, amount = 1) =>
  ItemBuilder.buildItem(PREVIEW_DICE, key, amount) as unknown as InventoryItem;

const state = (inventory: InventoryItem[], gold = 1000): InventoryState => ({
  inventory,
  equipment: {},
  abilities: {},
  gold,
});

describe("smeltOre", () => {
  it("turns two ore into an ingot, an odd one left over", () => {
    const result = smeltOre(state([build("copperOre", 5)]), "copperOre", build);
    if (!result.smelted) throw new Error(result.error);
    expect(result.ingot).toMatchObject({ key: "copperIngot", amount: 2 });
    expect(result.state.inventory[0]).toMatchObject({ key: "copperOre", amount: 1 });
    expect(result.state.inventory[1]).toMatchObject({ key: "copperIngot", amount: 2 });
    expect(result.state.gold).toBe(1000 - result.cost);
  });
  it("joins an ingot stack already carried", () => {
    const ingots = build("ironIngot", 3);
    const result = smeltOre(state([ingots, build("ironOre", 2)]), "ironOre", build);
    if (!result.smelted) throw new Error(result.error);
    expect(result.state.inventory[0]).toMatchObject({ id: ingots.id, amount: 4 });
    expect(result.state.inventory[1]).toBeNull();
  });
  it("smelts only as many as the gold pays for", () => {
    const plan = planSmelt(state([build("copperOre", 10)], 12), "copperOre")!;
    expect(plan).toMatchObject({ possible: 5, ingots: 2, ore: 4, cost: 10 });
  });
  it("smelts no more than the ore put in", () => {
    const result = smeltOre(state([build("copperOre", 9)]), "copperOre", build, 5);
    if (!result.smelted) throw new Error(result.error);
    expect(result.ingot.amount).toBe(2);
    expect(result.state.inventory[0]).toMatchObject({ key: "copperOre", amount: 5 });
  });
  it("lands where the ingots were dropped", () => {
    const result = smeltOre(
      state([build("ironOre", 2), null, null] as InventoryItem[]),
      "ironOre",
      build,
      2,
      {
        location: "inventory",
        slot: "2",
      },
    );
    if (!result.smelted) throw new Error(result.error);
    expect(result.state.inventory[2]).toMatchObject({ key: "ironIngot", amount: 1 });
  });
  it("refuses what isn't ore, or too little of it", () => {
    expect(smeltOre(state([build("copperIngot")]), "copperIngot", build).smelted).toBe(false);
    expect(smeltOre(state([build("copperOre", 1)]), "copperOre", build).smelted).toBe(false);
  });
});
