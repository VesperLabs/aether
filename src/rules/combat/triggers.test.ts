import { describe, expect, it } from "vitest";
import { getPierceKeep, getProcScale, rollPierce, rollTriggers } from "./triggers";

const triggers = [
  { event: "onAttackHit", type: "buff", name: "vampire", level: 1, percent: 50 },
  { event: "onAttackHit", type: "debuff", name: "poison", level: 2, percent: 50 },
  { event: "onAttackHit", type: "spell", name: "x", level: 1, percent: 100 },
  { event: "onHurt", type: "buff", name: "guard", level: 1, percent: 100 },
  { event: "onHurt", type: "debuff", name: "slow", level: 1, percent: 100 },
];

describe("rollTriggers", () => {
  it("fires on a low roll and sends buffs to self, debuffs to the other", () => {
    expect(rollTriggers(triggers, "onAttackHit", () => 0)).toEqual([
      { name: "vampire", level: 1, target: "self" },
      { name: "poison", level: 2, target: "other" },
    ]);
  });
  it("doesn't fire on a roll above its chance", () => {
    expect(rollTriggers(triggers, "onAttackHit", () => 0.9)).toEqual([]);
  });
  it("only fires onHurt buffs", () => {
    expect(rollTriggers(triggers, "onHurt", () => 0).map((t) => t.name)).toEqual(["guard"]);
  });
  it("copes with no triggers", () => {
    expect(rollTriggers(undefined, "onHurt", () => 0)).toEqual([]);
  });

  it("scales the chance by the hit's charge", () => {
    const one = [{ event: "onAttackHit", type: "buff", name: "haste", level: 1, percent: 40 }];
    const roll = (charge: number) =>
      rollTriggers(one, "onAttackHit", () => 0.3, getProcScale(charge)).length;
    expect(roll(1)).toBe(1);
    expect(roll(0)).toBe(0);
  });
});

describe("getProcScale", () => {
  it("is a quarter on a tap and as written on a full charge, whatever the weapon", () => {
    expect(getProcScale(0)).toBe(0.25);
    expect(getProcScale(0.5)).toBe(0.625);
    expect(getProcScale(1)).toBe(1);
  });
  it("leaves a hit with no charge as written", () => {
    expect(getProcScale(undefined)).toBe(1);
  });
});

describe("rollPierce", () => {
  const pierce = { event: "onShoot", type: "pierce", name: "pierce", level: 1, percent: 20 };
  /* Rolls in turn: each foe re-rolls, until one fails */
  const rolls = (...values: number[]) => {
    let i = 0;
    return () => values[i++] ?? 1;
  };

  it("passes a foe for every roll in a row under the chance, at the shot's charge", () => {
    expect(rollPierce([pierce], rolls(0.1, 0.1, 0.5)).count).toBe(2);
    expect(rollPierce([pierce], rolls(0.5)).count).toBe(0);
    /* A tap: a quarter of the chance */
    expect(rollPierce([pierce], rolls(0.06), getProcScale(0)).count).toBe(0);
    /* Copies add up */
    expect(rollPierce([pierce, pierce], rolls(0.39, 0.5)).count).toBe(1);
  });
  it("keeps more of its damage per foe as its level grows", () => {
    expect(rollPierce([pierce], rolls(0.5)).keep).toBe(0.6);
    expect(rollPierce([{ ...pierce, level: 3 }], rolls(0.5)).keep).toBe(0.8);
    expect(getPierceKeep(20)).toBe(0.9);
  });
  it("never pierces without the proc", () => {
    expect(rollPierce([], () => 0)).toEqual({ count: 0, keep: 1 });
    expect(rollPierce(undefined, () => 0).count).toBe(0);
  });
});
