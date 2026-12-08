import { calculateExpValue, calculateNextMaxExp } from "./exp";
import { describe, expect, it } from "vitest";
import {
  addValuesToExistingKeys,
  calculateStats,
  getBaseStats,
  mergeAndAddValues,
  type StatsInput,
} from "./rules";

const warrior = (overrides: Partial<StatsInput> = {}): StatsInput => ({
  baseStats: getBaseStats({ level: 1, charClass: "warrior" }),
  stats: { hp: 0, mp: 0, exp: 0 },
  ...overrides,
});

describe("calculateExpValue", () => {
  it("is a 25th of the exp bar at the mob's level, at least 5", () => {
    expect(calculateExpValue({ playerLevel: 1, mobLevel: 1 })).toBe(5);
    expect(calculateExpValue({ playerLevel: 10, mobLevel: 10 })).toBe(calculateNextMaxExp(10) / 25);
    expect(calculateExpValue({ playerLevel: 13, mobLevel: 13 })).toBe(42);
  });

  it("gives 10% more per level the mob is above, up to 5 levels", () => {
    const even = calculateNextMaxExp(12) / 25;
    expect(calculateExpValue({ playerLevel: 10, mobLevel: 12 })).toBe(Math.round(even * 1.2));
    expect(calculateExpValue({ playerLevel: 1, mobLevel: 20 })).toBe(
      Math.round((calculateNextMaxExp(20) / 25) * 1.5),
    );
  });

  it("gives 15% less per level the mob is below, and nothing past 5", () => {
    const even = calculateNextMaxExp(10) / 25;
    expect(calculateExpValue({ playerLevel: 12, mobLevel: 10 })).toBe(Math.round(even * 0.7));
    expect(calculateExpValue({ playerLevel: 15, mobLevel: 10 })).toBe(Math.round(even * 0.25));
    expect(calculateExpValue({ playerLevel: 16, mobLevel: 10 })).toBe(0);
  });

  it("reads levels the way parseInt does and treats junk as 0", () => {
    expect(calculateExpValue({ playerLevel: "12", mobLevel: "12abc" })).toBe(
      calculateExpValue({ playerLevel: 12, mobLevel: 12 }),
    );
    expect(calculateExpValue({ playerLevel: undefined, mobLevel: "x" })).toBe(5);
    expect(calculateExpValue({ playerLevel: 12, mobLevel: undefined })).toBe(0);
  });
});

describe("calculateNextMaxExp", () => {
  it("grows by 50 + 10% steps per level", () => {
    expect(calculateNextMaxExp(1)).toBe(50);
    expect(calculateNextMaxExp(2)).toBe(105);
    expect(calculateNextMaxExp(3)).toBe(165);
    expect(calculateNextMaxExp(10)).toBe(725);
  });

  it("is the base amount for levels below 2", () => {
    expect(calculateNextMaxExp(0)).toBe(50);
    expect(calculateNextMaxExp(-3)).toBe(50);
  });
});

describe("mergeAndAddValues", () => {
  it("adds shared keys and keeps the rest", () => {
    expect(mergeAndAddValues({ a: 1, b: 2 }, { b: 3, c: 4 })).toEqual({ a: 1, b: 5, c: 4 });
  });
  it("defaults to empty bags and does not change its inputs", () => {
    expect(mergeAndAddValues()).toEqual({});
    const a = { x: 1 };
    mergeAndAddValues(a, { x: 1 });
    expect(a).toEqual({ x: 1 });
  });
});

describe("addValuesToExistingKeys", () => {
  it("only adds into keys the first bag already has", () => {
    expect(addValuesToExistingKeys({ a: 1, b: 2 }, { b: 3, c: 4 })).toEqual({ a: 1, b: 5 });
  });
});

describe("getBaseStats", () => {
  it("gives the class stat a head start", () => {
    expect(getBaseStats({ level: 1, charClass: "mage" })).toMatchObject({
      intelligence: 4,
      strength: 2,
      dexterity: 2,
      vitality: 2,
    });
    expect(getBaseStats({ level: 3, charClass: "rogue" }).dexterity).toBe(7);
    expect(getBaseStats({ level: 9, charClass: "warrior" }).strength).toBe(14);
    expect(getBaseStats({ level: 9, charClass: "warrior" }).dexterity).toBe(10);
    expect(getBaseStats({ level: 1, charClass: "cleric" })).toMatchObject({
      intelligence: 3,
      vitality: 3,
    });
  });
  it("only warriors get fire resistance", () => {
    expect(getBaseStats({ charClass: "warrior" }).fireResistance).toBe(10);
    expect(getBaseStats({ charClass: "mage" })).not.toHaveProperty("fireResistance");
  });
  it("defaults to level 1", () => {
    expect(getBaseStats({ charClass: "mage" }).level).toBe(1);
  });
});

describe("calculateStats", () => {
  it("derives stats from a fresh level 1 warrior", () => {
    const { stats, setPieces } = calculateStats(warrior(), true);
    expect(setPieces).toEqual({});
    expect(stats).toMatchObject({
      level: 1,
      strength: 4,
      dexterity: 2,
      vitality: 2,
      intelligence: 2,
      maxHp: 44,
      maxMp: 16,
      hp: 44,
      mp: 16,
      defense: 2,
      minDamage: 1,
      maxDamage: 2,
      fireResistance: 10,
      castDelay: 990, // 2 intelligence: 1% faster
      attackDelay: 200,
      walkSpeed: 100.06,
      exp: 0,
      triggers: [],
    });
  });

  it("does not change its input", () => {
    const input = warrior({ buffs: [{ stats: { strength: 3 } }] });
    const copy = structuredClone(input);
    calculateStats(input, true);
    expect(input).toEqual(copy);
  });

  it("only heals dead resources when asked", () => {
    expect(calculateStats(warrior(), false).stats).toMatchObject({ hp: 0, mp: 0 });
    expect(calculateStats(warrior(), true).stats).toMatchObject({ hp: 44, mp: 16 });
  });

  it("keeps current hp/mp and clamps them to the new maximum", () => {
    const { stats } = calculateStats(warrior({ stats: { hp: 5, mp: 99999, exp: 42 } }), true);
    expect(stats).toMatchObject({ hp: 5, mp: 16, exp: 42 });
  });

  it("treats missing stats as a dead character with no exp", () => {
    const { stats } = calculateStats(warrior({ stats: {} }), false);
    expect(stats).toMatchObject({ hp: 0, mp: 0, exp: 0 });
  });

  it("ignores items in slots that are not active", () => {
    const equipment = { head: { key: "h", stats: { strength: 10 } } };
    const inactive = calculateStats(warrior({ equipment, activeItemSlots: [] })).stats;
    const active = calculateStats(warrior({ equipment, activeItemSlots: ["head"] })).stats;
    expect(inactive.strength).toBe(4);
    expect(active.strength).toBe(14);
  });

  it("adds up half-step damage from gear before rounding it down", () => {
    const half = { minDamage: 0.5, maxDamage: 1, minFireDamage: 0.5, maxFireDamage: 1 };
    const equip = (slots: string[]) =>
      calculateStats(
        warrior({
          equipment: Object.fromEntries(slots.map((slot) => [slot, { key: slot, stats: half }])),
          activeItemSlots: slots,
        }),
      ).stats;
    const bare = equip([]);
    const one = equip(["handRight"]);
    const two = equip(["handRight", "gloves"]);
    expect([one.minFireDamage, one.maxFireDamage]).toEqual([0, 1]);
    expect([two.minFireDamage, two.maxFireDamage]).toEqual([1, 2]);
    expect(two.minDamage).toBeGreaterThan(bare.minDamage);
    expect(Number.isInteger(one.minDamage)).toBe(true);
  });

  it("adds ability stats and collects triggers", () => {
    const trigger = { event: "onHurt", name: "thorns" };
    const { stats } = calculateStats(
      warrior({
        abilities: { "1": { key: "s", stats: { spellPower: 4 }, triggers: [trigger] } },
        activeItemSlots: ["1"],
      }),
    );
    expect(stats.spellPower).toBe(5); // 4 + 2 intelligence * 0.5
    expect(stats.triggers).toEqual([trigger]);
  });

  it("applies buffs and percent buffs to primary stats", () => {
    const { stats } = calculateStats(
      warrior({ buffs: [{ stats: { strength: 5 }, percentStats: { strength: 50 } }] }),
    );
    // strength 4 + 5 = 9, then +50% (rounded down) = 13
    expect(stats.strength).toBe(13);
  });

  it("scales maxHp by percent stats after the vitality bonus", () => {
    const { stats } = calculateStats(warrior({ buffs: [{ percentStats: { maxHp: 100 } }] }));
    expect(stats.maxHp).toBe(88);
  });

  it("scales weapon damage by percent after the weapon and attribute add up (brute)", () => {
    const plain = calculateStats(warrior()).stats;
    const { stats } = calculateStats(warrior({ buffs: [{ percentStats: { damage: 100 } }] }));
    expect(stats.minDamage).toBe(plain.minDamage * 2);
    expect(stats.maxDamage).toBe(plain.maxDamage * 2);
  });

  it("caps crit, dodge, resistances and walk speed", () => {
    const { stats } = calculateStats(
      warrior({
        buffs: [
          { stats: { critChance: 500, dodgeChance: 500, walkSpeed: 5000, fireResistance: 200 } },
        ],
      }),
    );
    expect(stats).toMatchObject({
      critChance: 100,
      dodgeChance: 60,
      fireResistance: 75,
      walkSpeed: 600,
    });
    const slow = calculateStats(warrior({ buffs: [{ stats: { walkSpeed: -500 } }] })).stats;
    expect(slow.walkSpeed).toBe(15);
  });

  it("activates a set bonus once enough different set pieces are worn", () => {
    const piece = (key: string) => ({ key, setName: "crab" });
    const two = calculateStats(
      warrior({
        equipment: { head: piece("a"), body: piece("b") },
        activeItemSlots: ["head", "body"],
      }),
    );
    expect(two.setPieces).toEqual({ crab: 2 });
    const equipment = { head: piece("a"), body: piece("b"), feet: piece("c") };
    const three = calculateStats(warrior({ equipment, activeItemSlots: ["head", "body", "feet"] }));
    expect(three.setPieces).toEqual({ crab: 3 });
    // Set stats the character does not have yet become NaN and then 0 (legacy quirk).
    expect(three.stats.waterResistance).toBe(0);
    // Crustacean Chic's 3-piece bonus at twice tier 1: Sturdy is +4 defense
    expect(three.stats.defense - two.stats.defense).toBe(4);
  });

  it("counts two of the same item as one set piece", () => {
    const piece = { key: "a", setName: "crab" };
    const { setPieces } = calculateStats(
      warrior({
        equipment: { ring1: piece, ring2: piece },
        activeItemSlots: ["ring1", "ring2"],
      }),
    );
    expect(setPieces).toEqual({ crab: 1 });
  });

  it("counts a carried bag as a worn set piece, once", () => {
    const bag = { key: "sack", base: "bag", setName: "crab" };
    const { setPieces } = calculateStats(
      warrior({
        equipment: { head: { key: "a", setName: "crab" } },
        activeItemSlots: ["head"],
        inventory: [null, bag, bag],
      }),
    );
    expect(setPieces).toEqual({ crab: 2 });
  });
});
