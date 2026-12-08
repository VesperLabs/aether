import { describe, expect, it } from "vitest";
import { ItemBuilder, type Dice } from "@/content";
import {
  breakChance,
  forgeOutcomes,
  upgradeCost,
  upgradedItem,
  upgradeRarity,
} from "./upgrade-rarity";
import type { InventoryItem, InventoryState } from "./types";

let next = 0;
const dice: Dice = { random: () => 0.5, newId: () => `id${next++}` };
type Built = InventoryItem & { id: string };
const build = (key: string, slots?: number) =>
  ({ ...ItemBuilder.buildItem(dice, { key, slots }) }) as Built;

/** A roll over every break chance: the piece always survives. */
const SAFE_ROLLS = { roll: 0.99, pick: 0 };

/** A stack of a material, kept on the ability bar so the inventory's slots stay as each test sets them. */
const stock = (key: string, amount = 10) => ({ ...build(key), amount });

const state = (over: Partial<InventoryState>): InventoryState => ({
  inventory: [null],
  equipment: {},
  abilities: { "6": stock("copperIngot"), "7": stock("linenScrap") },
  gold: 100_000,
  ...over,
});

describe("forging up a rarity", () => {
  it("adds a blank slot a step: common to magic to rare to pristine, then stops", () => {
    /* A scimitar: no unique or set piece at tier 1, so pristine is as far as it goes */
    const common = build("scimitar");
    const magic = upgradedItem(common)!;
    expect(magic).toMatchObject({ id: common.id, rarity: "magic", mods: [null, null] });
    const rare = upgradedItem(magic)!;
    expect(rare).toMatchObject({ rarity: "rare", mods: [null, null, null] });
    const pristine = upgradedItem(rare)!;
    expect(pristine).toMatchObject({ rarity: "pristine", mods: [null, null, null, null] });
    expect(upgradedItem(pristine)).toBeNull();
  });

  it("keeps the cards already slotted", () => {
    const carded = ItemBuilder.withMods(build("sword"), ["sharp"]);
    const upgraded = upgradedItem(carded)!;
    expect(upgraded.mods).toEqual(["sharp", null]);
    expect(upgraded.stats.maxDamage).toBe(carded.stats.maxDamage);
  });

  it("won't forge what takes no slots", () => {
    expect(upgradedItem(build("fireball"))).toBeNull();
    expect(upgradedItem(build("smallHpPotion"))).toBeNull();
  });

  it("raises it where it is, loose or worn, and takes the gold", () => {
    const loose = build("sword");
    const result = upgradeRarity(
      state({ inventory: [loose] }),
      { itemId: loose.id },
      SAFE_ROLLS,
      build,
    );
    if (!result.upgraded) throw new Error(result.error);
    expect(result.state.inventory[0]).toMatchObject({ id: loose.id, rarity: "magic" });
    expect(result.state.gold).toBe(100_000 - result.cost);
    expect(result.cost).toBe(upgradeCost(result.item));

    const worn = build("linenCap");
    const wornResult = upgradeRarity(
      state({ equipment: { helmet: worn } }),
      { itemId: worn.id, craft: "tailor" },
      SAFE_ROLLS,
      build,
    );
    if (!wornResult.upgraded) throw new Error(wornResult.error);
    expect(wornResult.state.equipment.helmet).toMatchObject({ id: worn.id, rarity: "magic" });
  });

  it("refuses without the gold", () => {
    const sword = build("sword");
    const result = upgradeRarity(
      state({ inventory: [sword], gold: 0 }),
      { itemId: sword.id },
      SAFE_ROLLS,
      build,
    );
    expect(result).toMatchObject({ upgraded: false, error: expect.stringContaining("gold") });
  });

  it("risks more the higher it goes", () => {
    const magic = upgradedItem(build("sword"))!;
    const rare = upgradedItem(magic)!;
    const pristine = upgradedItem(rare)!;
    const chances = [magic, rare, pristine].map(breakChance);
    expect(chances[0]).toBeGreaterThan(0);
    expect(chances[1]).toBeGreaterThan(chances[0]!);
    expect(chances[2]).toBeGreaterThan(chances[1]!);
  });

  it("breaks on a roll under the chance: the piece is lost, the gold spent anyway", () => {
    const sword = build("sword");
    const result = upgradeRarity(
      state({ inventory: [sword] }),
      { itemId: sword.id },
      { roll: 0, pick: 0 },
      build,
    );
    if (!result.upgraded) throw new Error(result.error);
    expect(result.broke).toBe(true);
    expect(result.item.id).toBe(sword.id);
    expect(result.state.gold).toBe(100_000 - result.cost);
    /* A short sword is tier-1 metal: a copper ore is left where it was */
    expect(result.salvage?.key).toBe("copperOre");
    expect(result.state.inventory[0]).toMatchObject({ key: "copperOre", amount: 1 });
  });

  it("lands where it was dropped if that slot is empty, as spellcraft's merge does", () => {
    const sword = build("sword");
    const other = build("dagger");
    const to = { location: "inventory", slot: 2 };
    const moved = upgradeRarity(
      state({ inventory: [sword, other, null] }),
      { itemId: sword.id, to: to },
      SAFE_ROLLS,
      build,
    );
    if (!moved.upgraded) throw new Error(moved.error);
    expect(moved.state.inventory[0]).toBeNull();
    expect(moved.state.inventory[2]).toMatchObject({ id: sword.id, rarity: "magic" });

    const taken = { location: "inventory", slot: 1 };
    const stayed = upgradeRarity(
      state({ inventory: [sword, other, null] }),
      { itemId: sword.id, to: taken },
      SAFE_ROLLS,
      build,
    );
    if (!stayed.upgraded) throw new Error(stayed.error);
    expect(stayed.state.inventory[0]).toMatchObject({ id: sword.id, rarity: "magic" });
    expect(stayed.state.inventory[1]).toBe(other);
  });

  it("offers every unique and set piece of the family and tier, and picks one", () => {
    const pristine = build("scimitar", 4);
    const tier2 = build("gladius", 4);
    expect(forgeOutcomes(pristine)).toEqual([]);
    /* A short sword's one: Squire's Oath's blade */
    expect(forgeOutcomes(build("sword", 4)).map((item) => item.key)).toEqual(["squiresBlade"]);
    const outcomes = forgeOutcomes(tier2).map((item) => item.key);
    expect(outcomes.length).toBeGreaterThan(1);
    expect(upgradedItem(tier2, 0)?.key).toBe(outcomes[0]);
    expect(upgradedItem(tier2, 0.99)?.key).toBe(outcomes.at(-1));
  });

  it("forges a pristine piece into a unique of its family and tier, cards and all", () => {
    const pristine = ItemBuilder.withMods(build("dagger", 4), ["sharp", null, null, null]);
    const unique = upgradedItem(pristine)!;
    expect(unique).toMatchObject({ key: "darkWhistler", rarity: "unique", id: pristine.id });
    expect(unique.mods).toEqual(["sharp", null, null, null]);
    expect(breakChance(unique)).toBeGreaterThan(breakChance(upgradedItem(build("dagger", 3))!));
    expect(upgradedItem(unique)).toBeNull();
  });

  it("takes its core material, one more than the step, and refuses without enough", () => {
    const sword = build("sword");
    const result = upgradeRarity(
      state({ inventory: [sword] }),
      { itemId: sword.id },
      SAFE_ROLLS,
      build,
    );
    if (!result.upgraded) throw new Error(result.error);
    /* Common to magic, the first step: two ingots, more than the one a break gives back */
    expect(result.state.abilities["6"]).toMatchObject({ key: "copperIngot", amount: 8 });

    /* Magic to rare, the second: three, and two aren't enough */
    const magic = build("sword", 2);
    const short = upgradeRarity(
      state({ inventory: [magic], abilities: { "6": stock("copperIngot", 2) } }),
      { itemId: magic.id },
      SAFE_ROLLS,
      build,
    );
    expect(short).toMatchObject({ upgraded: false, error: "You need 3 Copper Ingot." });
  });

  it("leaves hide and cloth to a tailor, and metal to a smith", () => {
    const coat = build("leatherCoat");
    const sword = build("sword");
    expect(forgeOutcomes(coat)).toEqual([]);
    expect(forgeOutcomes(coat, "tailor")).toHaveLength(1);
    expect(forgeOutcomes(sword, "tailor")).toEqual([]);
    const refused = upgradeRarity(
      state({ inventory: [sword] }),
      { itemId: sword.id, craft: "tailor" },
      SAFE_ROLLS,
      build,
    );
    expect(refused).toMatchObject({
      upgraded: false,
      error: "Short Sword is a smith's work, not mine.",
    });
  });
});
