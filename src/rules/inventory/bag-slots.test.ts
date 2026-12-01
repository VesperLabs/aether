import { describe, expect, it } from "vitest";
import { addInventoryItem } from "./edit";
import { isInventoryFull } from "./lookup";
import { MAX_INVENTORY_ITEMS } from "./constants";
import { moveItem } from "./move";
import { placeAt } from "./place-at";
import type { InventoryItem, InventoryState } from "./types";

const sword: InventoryItem = { id: "sword1", base: "sword", slot: "hands", type: "weapon" };
const bag = (id = "bag1"): InventoryItem => ({
  id,
  base: "bag",
  slot: "bag",
  type: "bag",
  items: [null, null],
});

const state = (inventory: (InventoryItem | null)[]): InventoryState => ({
  inventory,
  equipment: {},
  abilities: {},
  gold: 0,
});

const inv = (slot: number) => ({ location: "inventory", slot });
const context = { newId: () => "new" };
const BAG_SLOT = MAX_INVENTORY_ITEMS;

describe("placing a made item", () => {
  it("lands on a free slot past the end of a short inventory", () => {
    /* The inventory only grows as far as its last item: slot 20 is free, not out of range */
    const placed = placeAt(state([sword]), inv(20), { ...sword, id: "sword2" });
    expect(placed?.inventory[20]).toMatchObject({ id: "sword2" });
  });
  it("never lands on a taken slot", () => {
    expect(placeAt(state([sword]), inv(0), { ...sword, id: "sword2" })).toBeNull();
  });
});

describe("bag slots", () => {
  it("take only bags, while bags may go in a main slot too", () => {
    expect(placeAt(state([]), inv(BAG_SLOT), sword)).toBeNull();
    expect(placeAt(state([]), inv(0), bag())?.inventory[0]).toMatchObject({ id: "bag1" });
    expect(placeAt(state([]), inv(BAG_SLOT), bag())?.inventory[BAG_SLOT]).toMatchObject({
      id: "bag1",
    });
  });

  it("refuse a non-bag landing in one, either way round a swap", () => {
    const inventory: (InventoryItem | null)[] = [sword];
    inventory[BAG_SLOT] = bag();
    const s = state(inventory);
    expect(moveItem(s, { from: inv(0), to: inv(BAG_SLOT) }, context)).toMatchObject({
      moved: false,
    });
    /* The sword would be swapped into the bag slot */
    expect(moveItem(s, { from: inv(BAG_SLOT), to: inv(0) }, context)).toMatchObject({
      moved: false,
    });
    expect(moveItem(s, { from: inv(BAG_SLOT), to: inv(1) }, context)).toMatchObject({
      moved: true,
    });
    expect(moveItem(s, { from: inv(BAG_SLOT), to: inv(BAG_SLOT + 1) }, context)).toMatchObject({
      moved: true,
    });
  });

  it("are where a new bag goes first, and don't count toward a full inventory", () => {
    const full = new Array(MAX_INVENTORY_ITEMS).fill(sword);
    expect(isInventoryFull(full)).toBe(true);
    expect(isInventoryFull(full, bag())).toBe(false);
    expect(addInventoryItem(full, bag())[BAG_SLOT]).toMatchObject({ id: "bag1" });
    expect(addInventoryItem([], sword)[0]).toMatchObject({ id: "sword1" });
    const bagsFull: (InventoryItem | null)[] = [];
    for (let i = 0; i < 4; i++) bagsFull[BAG_SLOT + i] = bag(`bag${i}`);
    expect(addInventoryItem(bagsFull, bag("bag9"))[0]).toMatchObject({ id: "bag9" });
  });
});
