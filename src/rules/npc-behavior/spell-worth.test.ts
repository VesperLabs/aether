import { describe, expect, it } from "vitest";
import { findSuitableAbility } from "./abilities";
import { getSpellBand } from "./reach";
import { getSpellBudget } from "./spell-worth";

const fire = getSpellBand("fireball")!;
const fireball = (min: number, max: number) => ({
  base: "fireball",
  cast: { mpCost: 10 },
  effects: { minFireDamage: min, maxFireDamage: max },
});

function choose(spell: ReturnType<typeof fireball>, mp: number, victim: object = {}) {
  const stats = {
    minDamage: 4,
    maxDamage: 6,
    attackDelay: 300,
    castDelay: 700,
    hp: 50,
    mp,
    maxMp: 100,
  };
  return findSuitableAbility(
    {
      self: { x: 0, y: 0 },
      target: { x: fire.min + 1, y: 0 },
      abilities: { "1": spell },
      buffs: [],
      lastCast: {},
      now: 100_000,
      stats,
      castDelay: stats.castDelay,
      budget: getSpellBudget(stats, victim),
    },
    () => 0.5,
  ).abilitySlot;
}

describe("a hunter weighing its spells against its attack", () => {
  it("casts a spell that outdamages its swing", () => {
    expect(choose(fireball(20, 30), 100)).toBe("1");
  });

  it("swings rather than cast a spell weaker than its swing", () => {
    expect(choose(fireball(1, 2), 100)).toBeUndefined();
  });

  it("counts its swing after the foe's armor, and the spell after its resistances", () => {
    const stats = { minDamage: 8, maxDamage: 16, level: 1 };
    const armored = { defense: 1000 };
    expect(getSpellBudget(stats, {})!.attackDamage).toBe(12);
    expect(getSpellBudget(stats, armored)!.attackDamage).toBeLessThan(2);
    expect(choose(fireball(3, 7), 100, armored)).toBe("1");
    expect(choose(fireball(3, 7), 100, { ...armored, fireResistance: 100 })).toBeUndefined();
  });

  it("keeps a reserve of mp, swinging while it refills", () => {
    expect(choose(fireball(20, 30), 40)).toBe("1");
    expect(choose(fireball(20, 30), 30)).toBeUndefined();
  });
});
