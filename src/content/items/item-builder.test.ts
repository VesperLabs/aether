import { describe, expect, it } from "vitest";
import { cloneJson, type Dice } from "../random";
import { ItemBuilder, rarityForSlots } from "./item-builder";
import { ITEM_CATALOG } from "./item-catalog";
import { getSetBonus, itemSetList, reachedSetBonus } from "./item-sets";
import { itemEffects, scaleMod } from "./mods";
import { stackableItems } from "./stackable";

const dice: Dice = { random: () => 0.5, newId: () => "id" };
const build = (ref: Parameters<typeof ItemBuilder.buildItem>[1], amount?: number) =>
  ItemBuilder.buildItem(dice, ref, amount);

describe("buildItem", () => {
  it("builds a family tier with blank slots, its count setting its rarity", () => {
    expect(build("linenCap")).toMatchObject({ rarity: "common", mods: [null] });
    expect(build({ key: "linenCap", slots: 2 })).toMatchObject({
      rarity: "magic",
      mods: [null, null],
    });
    expect(build({ key: "linenCap", slots: 3 })?.rarity).toBe("rare");
    expect(build({ key: "linenCap", slots: 4 })?.rarity).toBe("pristine");
  });

  it("gives no slots to unique or rare stackables: materials, cards and balls", () => {
    for (const key of ["wyrmScale", "goldOre", "wyrmCard", "masterBall", "ruby"]) {
      expect(build(key)?.mods, key).toBeUndefined();
    }
  });

  it("caps slots at four", () => {
    expect(build({ key: "sword", slots: 9 })?.mods).toHaveLength(4);
  });

  it("gives uniques and set pieces every slot and their fixed mod on top", () => {
    const whistler = build("darkWhistler")!;
    expect(whistler).toMatchObject({ rarity: "unique", fixedMod: "venomous" });
    expect(whistler.mods).toEqual([null, null, null, null]);
    expect(whistler.triggers).toEqual(scaleMod("venomous", 1).triggers);
    expect(build("tizona")).toMatchObject({ rarity: "set", setName: "cids", fixedMod: "precise" });
  });

  it("never gives bags, spells or stackables slots", () => {
    expect(build({ key: "smallPouch", slots: 3 } as never)).toMatchObject({ rarity: "rare" });
    expect(build("smallPouch")?.mods).toBeUndefined();
    expect(build("adrisBasket")?.mods).toBeUndefined();
    expect(build("fireball")?.mods).toBeUndefined();
    expect(build("smallHpPotion", 5)).toMatchObject({ amount: 5, mods: undefined });
  });

  it("scales a family's stats by tier, and the same for every item on that tier", () => {
    const cap = ITEM_CATALOG.linenCap.stats.defense;
    expect(ITEM_CATALOG.spellweaveCap.stats.defense).toBe(cap * 3);
    expect(ITEM_CATALOG.spellweaveCap.level).toBe(17);
  });

  it("lets a higher tier stackable or spell take only its name, look and stats from its base", () => {
    expect(ITEM_CATALOG.fireball2).toMatchObject({ name: "Fireball", texture: "scroll-red" });
    for (const [key, own] of Object.entries(stackableItems).flatMap(([, items]) =>
      Object.entries(items as Record<string, { tint?: string }>),
    )) {
      expect(ITEM_CATALOG[key].tint, key).toBe(own.tint);
    }
  });

  it("is null for keys that don't exist", () => {
    expect(build("nope")).toBeNull();
  });

  it("doesn't change the catalog", () => {
    const before = cloneJson(ITEM_CATALOG.darkWhistler);
    build("darkWhistler");
    expect(ITEM_CATALOG.darkWhistler).toEqual(before);
  });
});

describe("getItemCost", () => {
  const cost = (key: string) => ItemBuilder.getItemCost(ITEM_CATALOG[key]);

  it("prices cards by rarity and their mob's level, well above its gear", () => {
    expect(cost("crabCard")).toBe(40);
    expect(cost("hornetCard")).toBeGreaterThan(cost("crabCard"));
    expect(cost("hoganCard")).toBeGreaterThan(cost("bearCard"));
    expect(cost("wyrmCard")).toBeGreaterThan(cost("hoganCard"));
    expect(cost("crabCard")).toBeGreaterThan(cost("sword"));
  });

  it("prices rarer stackables higher", () => {
    expect(cost("ruby")).toBeGreaterThan(cost("redApple"));
  });
});

describe("rarityForSlots", () => {
  it("is common, then magic, then rare, then pristine: one more slot each", () => {
    expect([1, 2, 3, 4].map(rarityForSlots)).toEqual(["common", "magic", "rare", "pristine"]);
  });
});

describe("mods", () => {
  it("give an item its look: a fixed mod's effect, then each filled slot's", () => {
    expect(itemEffects({ fixedMod: "fiery", mods: [null, "frozen", "sharp"] })).toEqual([
      "fire",
      "water",
    ]);
    expect(itemEffects({ fixedMod: "venomous" })).toEqual([]);
  });

  it("multiply by tier, the same as buffs by level", () => {
    expect(scaleMod("strong", 3).stats).toEqual({ strength: 6 });
    expect(scaleMod("venomous", 2).triggers[0]).toMatchObject({ level: 2, percent: 20 });
  });

  it("keep half steps exact, for the stats to round once they add up", () => {
    expect(scaleMod("sharp", 1).stats).toEqual({ minDamage: 0.5, maxDamage: 1 });
    expect(scaleMod("sharp", 3).stats).toEqual({ minDamage: 1.5, maxDamage: 3 });
  });
});

describe("sets", () => {
  it("keep every piece in the set's tier", () => {
    for (const [setName, set] of Object.entries(itemSetList)) {
      for (const key of Object.keys(set.pieces)) {
        expect(ITEM_CATALOG[key], key).toMatchObject({ setName, tier: set.tier, rarity: "set" });
      }
    }
  });

  it("add their bonus mods' stats at twice the set's tier, their procs at the tier", () => {
    expect(getSetBonus("cids")).toMatchObject({
      name: "El Cid's Swords",
      pieces: 2,
      tiers: [
        {
          pieces: 2,
          stats: { critChance: 12, blockChance: 12 },
          triggers: [expect.objectContaining({ name: "bleed", level: 2 })],
        },
      ],
    });
    expect(getSetBonus("nope")).toBeUndefined();
  });

  it("add each bonus their worn pieces reach, on top of the ones before", () => {
    const [three, five] = getSetBonus("squires")!.tiers;
    expect([three.pieces, five.pieces]).toEqual([3, 5]);
    expect(reachedSetBonus("squires", 2).stats).toEqual({});
    expect(reachedSetBonus("squires", 4).stats).toEqual(three.stats);
    const all = reachedSetBonus("squires", 5).stats;
    for (const [stat, value] of Object.entries(five.stats)) {
      expect(all[stat]).toBe((three.stats[stat] ?? 0) + value);
    }
  });

  it("need no more pieces for a bonus than the set has", () => {
    for (const name of Object.keys(itemSetList)) {
      const set = getSetBonus(name)!;
      for (const tier of set.tiers) expect(tier.pieces, name).toBeLessThanOrEqual(set.pieces);
    }
  });
});

describe("spells", () => {
  /* Reactions go off the moment they're pressed, or they'd never beat the hit */
  it("all take time to cast, but the dodge, shield block and bombs", () => {
    /* A bomb drops like an item: a timed cast would turn its caster to the aim first */
    const instant = ["dodge", "shield-block", "smoke-bomb", "poison-bomb", "fire-bomb"];
    const spells = Object.values(ITEM_CATALOG).filter(
      (item) => item.type === "spell" && !instant.includes(item.base),
    );
    expect(spells.filter((spell) => !spell.cast?.castTime).map((spell) => spell.key)).toEqual([]);
  });
});

describe("ITEM_CATALOG", () => {
  it("grows every weapon's damage past tier 1, even a 0 minimum", () => {
    for (const item of Object.values(ITEM_CATALOG)) {
      if (item.tier < 2 || item.stats?.maxDamage === undefined) continue;
      expect(item.stats.minDamage, item.key).toBeGreaterThan(0);
    }
  });
});
