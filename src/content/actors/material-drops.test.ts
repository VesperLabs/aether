import { describe, expect, it } from "vitest";
import { MATERIAL_DROP_CHANCE, RARITY_DROP_CHANCE } from "../items/drop-rates";
import { actors } from "./actors";
import { materialDrops, materialsForLevel } from "./material-drops";

const keys = (line: Parameters<typeof materialsForLevel>[0], level: number) =>
  materialsForLevel(line, level).map((resource) => resource.key);

describe("materialsForLevel", () => {
  it("drops the common item of the actor's tier, and every rarer one up to it", () => {
    expect(keys("ore", 3)).toEqual(["copperOre", "silverOre"]);
    expect(keys("ore", 9)).toEqual(["silverOre", "ironOre", "goldOre"]);
    expect(keys("wood", 17)).toEqual(["yewLog"]);
  });
  it("falls back to the highest common item made when its tier has none", () => {
    expect(keys("cloth", 60)).toEqual(["spellweaveScrap"]);
  });
});

describe("materialDrops", () => {
  it("takes the biome's lines with the actor's own after them", () => {
    const drops = materialDrops({ biome: "plains", materials: [{ line: "ore", chance: 2 }] }, 1);
    expect(drops).toEqual([
      { item: "rawhide", chance: MATERIAL_DROP_CHANCE, amount: [1, 2] },
      { item: "copperOre", chance: 2, amount: [1, 2] },
      { item: "silverOre", chance: 300, amount: [1, 1] },
    ]);
  });
  it("halves a precious ore's odds for each tier it sits below the actor", () => {
    const drops = materialDrops({ materials: ["ore"] }, 9);
    const chance = (key: string) => drops.find((drop) => drop.item === key)?.chance;
    expect(chance("silverOre")).toBe(2 * chance("goldOre")!);
  });
  it("drops diamond a quarter as often as another gem", () => {
    const drops = materialDrops({ materials: ["gem"] }, 1);
    const chance = (key: string) => drops.find((drop) => drop.item === key)?.chance;
    expect(chance("diamond")).toBe(4 * chance("ruby")!);
  });
  it("is added to an actor's drops", () => {
    expect(actors.bat.drops).toContainEqual({
      item: "copperOre",
      chance: MATERIAL_DROP_CHANCE,
      amount: [1, 2],
    });
    expect(actors.bat.drops).toContainEqual({ item: "silverOre", chance: 300, amount: [1, 1] });
  });
});

describe("drop odds by rarity", () => {
  it("gives a drop naming no chance its rarity's odds", () => {
    expect(actors.crab.drops).toContainEqual({
      item: "crabWalkers",
      chance: RARITY_DROP_CHANCE.set,
    });
  });

  it("drop as often as rare gear, one at a time", () => {
    const gems = materialDrops({ biome: "cave" }, 1).filter((drop) => drop.item !== "copperOre");
    const odds = gems.filter((drop) => drop.item !== "silverOre");
    expect(1 / odds.reduce((sum, drop) => sum + 1 / drop.chance, 0)).toBeCloseTo(
      RARITY_DROP_CHANCE.rare,
      -1,
    );
    expect(gems.every((drop) => drop.amount?.[1] === 1)).toBe(true);
  });
});
