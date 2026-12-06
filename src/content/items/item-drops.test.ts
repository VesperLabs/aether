import { describe, expect, it } from "vitest";
import type { Dice } from "../random";
import { magicFindBonus, randomDropLevels, rollDrop, rollSlots } from "./item-drops";
import { ITEM_CATALOG } from "./item-catalog";

function seededDice(seed: number): Dice {
  let s = seed;
  return {
    random: () => {
      s = (s * 1664525 + 1013904223) % 4294967296;
      return s / 4294967296;
    },
    newId: () => "id",
  };
}

function rollMany(mobLevel: number, magicFind: number, count = 40_000) {
  const dice = seededDice(42);
  const drops = [];
  for (let i = 0; i < count; i++) {
    const drop = rollDrop(dice, mobLevel, magicFind);
    if (drop) drops.push(drop);
  }
  return drops;
}

describe("randomDropLevels", () => {
  it("drops an item from one level below its own up to the spread above", () => {
    expect(randomDropLevels("sword")).toEqual({ min: 1, max: 17 });
    expect(randomDropLevels("ochriteArmet")).toEqual({ min: 16, max: 33 });
  });

  it("never drops exclusive items or stackables at random", () => {
    expect(randomDropLevels("eyeOfForest")).toBeUndefined();
    expect(randomDropLevels("smallHpPotion")).toBeUndefined();
  });
});

describe("magicFindBonus", () => {
  it("has diminishing returns and never reaches triple odds", () => {
    expect(magicFindBonus(0)).toBe(0);
    expect(magicFindBonus(250)).toBe(1);
    expect(magicFindBonus(1000) - magicFindBonus(750)).toBeLessThan(magicFindBonus(250));
    expect(magicFindBonus(1_000_000)).toBeLessThan(2);
  });
});

describe("rollDrop", () => {
  it("only gives items in the monster's level range", () => {
    for (const drop of rollMany(30, 0)) {
      const level = ITEM_CATALOG[drop.key].level;
      expect(level).toBeLessThanOrEqual(31);
      expect(level).toBeGreaterThanOrEqual(30 - 16);
    }
  });

  it("drops something about one kill in eighteen, mostly with 2 slots or fewer", () => {
    const drops = rollMany(10, 0);
    const rate = drops.length / 40_000;
    expect(rate).toBeGreaterThan(0.03);
    expect(rate).toBeLessThan(0.07);
    const rares = drops.filter((d) => d.slots >= 3).length;
    expect(rares / drops.length).toBeLessThan(0.15);
    expect(drops.every((d) => d.slots >= 0 && d.slots <= 4)).toBe(true);
  });

  it("finds more 3 and 4 slot gear with magic find", () => {
    const rares = (mf: number) => rollMany(10, mf).filter((d) => d.slots >= 3).length;
    expect(rares(250)).toBeGreaterThan(rares(0) * 1.5);
  });
});

describe("rollDrop for a class", () => {
  const casterOf = (key: string) => ITEM_CATALOG[key]!.requirements?.charClass;
  const spellShare = (charClass: string | undefined) => {
    const dice = seededDice(7);
    const spells: string[] = [];
    for (let i = 0; i < 400_000; i++) {
      const drop = rollDrop(dice, 5, 0, charClass);
      if (drop && ITEM_CATALOG[drop.key]!.type === "spell") spells.push(drop.key);
    }
    return spells.filter((key) => casterOf(key) === "mage").length / spells.length;
  };

  it("drops the killer's own class spells more than other classes'", () => {
    /* As shares of what drops for no known class, so it holds as classes gain spells */
    const base = spellShare(undefined);
    expect(spellShare("mage")).toBeGreaterThan(base * 1.5);
    expect(spellShare("cleric")).toBeLessThan(base * 0.75);
  });
});

describe("rollSlots", () => {
  it("rolls 1 to 4 slots, mostly one, at the world drop odds", () => {
    const dice = seededDice(7);
    const counts = [0, 0, 0, 0, 0];
    for (let i = 0; i < 10000; i++) counts[rollSlots(dice)]!++;
    // Weights 710/200/60/15 out of 985.
    expect(counts[0]).toBe(0);
    expect(counts[1]! / 10000).toBeCloseTo(710 / 985, 1);
    expect(counts[4]! / 10000).toBeCloseTo(15 / 985, 1);
    expect(counts.reduce((a, b) => a + b)).toBe(10000);
  });
});
