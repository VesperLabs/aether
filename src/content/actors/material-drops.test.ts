import { describe, expect, it } from "vitest";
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
  it("takes the biome's table with the actor's own odds over it", () => {
    const drops = materialDrops({ biome: "plains", materials: { ore: 2 } }, 1);
    expect(drops).toEqual([
      { item: "rawhide", chance: 6, amount: [1, 2] },
      { item: "copperOre", chance: 2, amount: [1, 2] },
      { item: "silverOre", chance: 18, amount: [1, 2] },
    ]);
  });
  it("halves a precious ore's odds for each tier it sits below the actor", () => {
    const drops = materialDrops({ materials: { ore: 10 } }, 9);
    const chance = (key: string) => drops.find((drop) => drop.item === key)?.chance;
    expect(chance("silverOre")).toBe(2 * chance("goldOre")!);
  });
  it("drops diamond a quarter as often as another gem", () => {
    const drops = materialDrops({ materials: { gem: 40 } }, 1);
    const chance = (key: string) => drops.find((drop) => drop.item === key)?.chance;
    expect(chance("diamond")).toBe(4 * chance("ruby")!);
  });
  it("is added to an actor's drops", () => {
    expect(actors.bat.drops).toContainEqual({ item: "copperOre", chance: 5, amount: [1, 2] });
    expect(actors.bat.drops).toContainEqual({ item: "silverOre", chance: 36, amount: [1, 2] });
  });
});
