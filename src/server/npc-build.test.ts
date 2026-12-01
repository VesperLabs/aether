import { describe, expect, it } from "vitest";
import type { Dice } from "@/content";
import { buildShop } from "./npc-build";

let next = 0;
const diceAt = (roll: number): Dice => ({ random: () => roll, newId: () => `id${next++}` });
const shelves = [
  { item: "carrot", stock: 2 },
  { item: "copperOre", stock: 3, chance: 0.4 },
];

describe("a keeper's shelves", () => {
  it("stocks a chance line only on days it rolls under its chance", () => {
    const lucky = buildShop(diceAt(0.1), shelves)!;
    expect(lucky.map((slot) => slot.item?.key)).toEqual(["carrot", "copperOre"]);
    const unlucky = buildShop(diceAt(0.9), shelves)!;
    expect(unlucky.map((slot) => slot.item?.key)).toEqual(["carrot"]);
  });
});
