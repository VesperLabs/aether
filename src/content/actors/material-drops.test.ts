import { describe, expect, it } from "vitest";
import { actors } from "./actors";
import { materialDrops, materialForLevel } from "./material-drops";

describe("materialForLevel", () => {
  it("drops the grade of the actor's tier", () => {
    expect(materialForLevel("ore", 3)).toBe("copperOre");
    expect(materialForLevel("ore", 9)).toBe("tinOre");
    expect(materialForLevel("wood", 17)).toBe("yewLog");
  });
  it("falls back to the highest grade made when its tier has none", () => {
    expect(materialForLevel("cloth", 60)).toBe("spellweaveScrap");
  });
});

describe("materialDrops", () => {
  it("takes the biome's table with the actor's own odds over it", () => {
    const drops = materialDrops({ biome: "mountain", materials: { ore: 2 } }, 1);
    expect(drops).toEqual([
      { item: "copperOre", chance: 2, amount: [1, 2] },
      { item: "rawhide", chance: 12, amount: [1, 2] },
    ]);
  });
  it("is added to an actor's drops", () => {
    expect(actors.bat.drops).toContainEqual({ item: "copperOre", chance: 4, amount: [1, 2] });
  });
});
