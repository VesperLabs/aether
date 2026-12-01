import { describe, expect, it } from "vitest";
import { ItemBuilder, PREVIEW_DICE } from "@/content";
import { craftJewel, planJewel } from "./jewelcraft";
import type { InventoryItem, InventoryState } from "./types";

const build = (key: string, amount = 1) =>
  ItemBuilder.buildItem(PREVIEW_DICE, key, amount) as unknown as InventoryItem;

const state = (inventory: (InventoryItem | null)[], gold = 1000): InventoryState => ({
  inventory,
  equipment: {},
  abilities: {},
  gold,
});

describe("craftJewel", () => {
  it("sets a gem in a bar: the gem's family at the bar's tier", () => {
    const start = state([build("goldBar", 2), build("ruby", 1), null]);
    const result = craftJewel(start, { kind: "ring", barKey: "goldBar", gemKey: "ruby" }, build);
    if (!result.made) throw new Error(result.error);
    expect(result.item).toMatchObject({ key: "goldRubyRing", tier: 2, rarity: "common" });
    expect(result.state.inventory[0]).toMatchObject({ key: "goldBar", amount: 1 });
    expect(result.state.inventory[1]).toMatchObject({ key: "goldRubyRing" });
    expect(result.state.gold).toBe(1000 - result.cost);
  });

  it("makes a plain piece without a gem, where it was dropped", () => {
    const start = state([build("silverBar"), null, null]);
    const to = { location: "inventory", slot: 2 };
    const result = craftJewel(start, { kind: "amulet", barKey: "silverBar" }, build, to);
    if (!result.made) throw new Error(result.error);
    expect(result.state.inventory[2]).toMatchObject({ key: "silverAmulet" });
  });

  it("refuses what isn't bar, or without the gold", () => {
    const carried = state([build("copperIngot"), build("silverBar")], 0);
    expect(planJewel(carried, { kind: "ring", barKey: "copperIngot" })).toBeUndefined();
    const result = craftJewel(carried, { kind: "ring", barKey: "silverBar" }, build);
    expect(result).toMatchObject({ made: false, error: expect.stringContaining("gold") });
  });
});
