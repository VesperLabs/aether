import { describe, expect, it } from "vitest";
import { canTakeLoot, LOOT_OWNER_TIME, splitGold } from "./ownership";

describe("canTakeLoot", () => {
  const sword = { item: { type: "weapon" }, ownerIds: ["a", "b"], dropTime: 1000 };

  it("lets owners take it at once", () => {
    expect(canTakeLoot(sword, "b", 1000)).toBe(true);
  });

  it("keeps others off it until the owner time is up", () => {
    expect(canTakeLoot(sword, "c", 1000 + LOOT_OWNER_TIME - 1)).toBe(false);
    expect(canTakeLoot(sword, "c", 1000 + LOOT_OWNER_TIME)).toBe(true);
  });

  it("lets anyone take gold or an unowned drop", () => {
    expect(canTakeLoot({ ...sword, item: { type: "gold" } }, "c", 1000)).toBe(true);
    expect(canTakeLoot({ ...sword, ownerIds: undefined }, "c", 1000)).toBe(true);
  });
});

describe("splitGold", () => {
  it("splits evenly and gives the remainder to the grabber", () => {
    expect(splitGold(10, ["a", "b", "c"])).toEqual([
      { id: "a", amount: 4 },
      { id: "b", amount: 3 },
      { id: "c", amount: 3 },
    ]);
  });

  it("leaves out members whose share is nothing", () => {
    expect(splitGold(1, ["a", "b"])).toEqual([{ id: "a", amount: 1 }]);
  });
});
