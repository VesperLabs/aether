import { describe, expect, it } from "vitest";
import { ITEM_KEYS, findItemKey, joinItemWords } from "./item-keys";

describe("item keys", () => {
  it("are unique across every type and rarity", () => {
    const keys = ITEM_KEYS.map((entry) => entry.key.toLowerCase());
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("find their type and rarity, ignoring case", () => {
    expect(findItemKey("SWORD")).toMatchObject({ key: "sword", type: "weapon", rarity: "common" });
    expect(findItemKey("nope")).toBeUndefined();
  });
});

describe("spell levels", () => {
  it("tell same-named spells apart by level", () => {
    expect(findItemKey("fireball")?.name).toBe("Fireball Lv. 1");
    expect(findItemKey("fireball2")).toMatchObject({
      name: "Fireball Lv. 2",
      look: { texture: "scroll-red" },
    });
  });
});

describe("typed item names", () => {
  it("finds an item by its name, ignoring case and spaces", () => {
    expect(findItemKey("copper ingot")?.key).toBe("copperIngot");
    expect(findItemKey("CopperIngot")?.key).toBe("copperIngot");
  });

  it("joins a name's words into one, up to a count or once it is an item", () => {
    expect(joinItemWords(["copper", "ingot", "5"])).toEqual(["copper ingot", "5"]);
    expect(joinItemWords(["sword", ""])).toEqual(["sword", ""]);
    expect(joinItemWords(["sword", "3"])).toEqual(["sword", "3"]);
  });
});
