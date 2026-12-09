import { describe, expect, it } from "vitest";
import {
  calculateElementalDamage,
  calculateStealthVisibilityPercent,
  calculateWeaponDamage,
  rollAttack,
} from "./index";

const attacker = {
  minDamage: 10,
  maxDamage: 10,
  accuracy: 0,
  armorPierce: 1,
  critChance: 0,
};
const victim = { defense: 1, dodgeChance: 0, blockChance: 0 };

describe("calculateElementalDamage", () => {
  it("scales fire damage by the attacker's fire and water damage percents", () => {
    const result = calculateElementalDamage(
      {
        minFireDamage: 10,
        maxFireDamage: 10,
        minWaterDamage: 4,
        maxWaterDamage: 4,
        fireDamagePercent: 50,
      },
      {},
      () => 0,
    );
    expect(result.eleDamage).toBe(19);
    expect(
      calculateElementalDamage(
        { minWaterDamage: 4, maxWaterDamage: 4, waterDamagePercent: 50 },
        {},
        () => 0,
      ).eleDamage,
    ).toBe(6);
  });

  it("rolls each range and reduces by resistance, holy ignores it", () => {
    const result = calculateElementalDamage(
      {
        minFireDamage: 10,
        maxFireDamage: 10,
        minWaterDamage: 4,
        maxWaterDamage: 4,
        minHolyDamage: 6,
        maxHolyDamage: 6,
      },
      { fireResistance: 50, waterResistance: 100, holyResistance: 100 },
      () => 0,
    );
    expect(result).toEqual({ eleDamage: 5, holyDamage: 6, elements: ["fire"] });
  });

  it("orders elements strongest first", () => {
    const result = calculateElementalDamage(
      { minFireDamage: 2, maxFireDamage: 2, minEarthDamage: 9, maxEarthDamage: 9 },
      {},
      () => 0,
    );
    expect(result.elements).toEqual(["earth", "fire"]);
    expect(result.eleDamage).toBe(11);
  });

  it("rolls inside the range from the rng", () => {
    const low = calculateElementalDamage({ minFireDamage: 1, maxFireDamage: 5 }, {}, () => 0);
    const high = calculateElementalDamage({ minFireDamage: 1, maxFireDamage: 5 }, {}, () => 0.99);
    expect([low.eleDamage, high.eleDamage]).toEqual([1, 5]);
  });
});

describe("calculateWeaponDamage", () => {
  const stats = { minDamage: 10, maxDamage: 20 };
  it("rolls between min and max without a charge", () => {
    expect(calculateWeaponDamage(stats, () => 0)).toBe(10);
    expect(calculateWeaponDamage(stats, () => 0.99)).toBe(20);
  });
  it("is min on a tap, max on a full charge and in between otherwise", () => {
    expect(calculateWeaponDamage(stats, () => 0.99, 0)).toBe(10);
    expect(calculateWeaponDamage(stats, () => 0, 1)).toBe(20);
    expect(calculateWeaponDamage(stats, () => 0, 0.5)).toBe(15);
    expect(calculateWeaponDamage(stats, () => 0, 0.3)).toBe(13);
  });
});

describe("calculateElementalDamage", () => {
  const fire = { minFireDamage: 10, maxFireDamage: 20 };
  it("slides from min to max with a charge instead of rolling", () => {
    expect(calculateElementalDamage(fire, {}, () => 0.99, 0).eleDamage).toBe(10);
    expect(calculateElementalDamage(fire, {}, () => 0, 0.5).eleDamage).toBe(15);
    expect(calculateElementalDamage(fire, {}, () => 0, 1).eleDamage).toBe(20);
  });
});

describe("rollAttack", () => {
  it("misses when the dodge roll is under the dodge chance minus accuracy", () => {
    expect(rollAttack(attacker, { ...victim, dodgeChance: 100 }, undefined, () => 0)).toEqual({
      outcome: "miss",
    });
    expect(
      rollAttack(
        { ...attacker, accuracy: 100 },
        { ...victim, dodgeChance: 100 },
        undefined,
        () => 0,
      ).outcome,
    ).toBe("hit");
  });

  it("misses more when the attacker is blinded, whatever their accuracy", () => {
    const blind = { ...attacker, accuracy: 100, missChance: 50 };
    expect(rollAttack(blind, victim, undefined, () => 0.3).outcome).toBe("miss");
    expect(rollAttack(blind, victim, undefined, () => 0.6).outcome).toBe("hit");
  });

  it("blocks when the block roll is under the block chance", () => {
    expect(rollAttack(attacker, { ...victim, blockChance: 100 }, undefined, () => 0)).toEqual({
      outcome: "block",
    });
  });

  it("hits for the weapon damage, physical first", () => {
    expect(rollAttack(attacker, victim, undefined, () => 0.5)).toEqual({
      outcome: "hit",
      isCritical: false,
      physicalDamage: 10,
      eleDamage: 0,
      elements: ["physical"],
      totalDamage: 10,
    });
  });

  it("turns a share of the swing to fire (flame slash)", () => {
    const quarter = rollAttack(attacker, victim, { fireConversion: 25 }, () => 0.5);
    expect(quarter).toMatchObject({ physicalDamage: 7, eleDamage: 2, totalDamage: 9 });
    expect(quarter.outcome === "hit" && quarter.elements).toEqual(["physical", "fire"]);
    const whole = rollAttack(attacker, victim, { fireConversion: 100 }, () => 0.5);
    expect(whole).toMatchObject({ physicalDamage: 0, eleDamage: 10, elements: ["fire"] });
  });

  it("hits harder than the swing past a full conversion", () => {
    const past = rollAttack(attacker, victim, { fireConversion: 150 }, () => 0.5);
    expect(past).toMatchObject({ physicalDamage: 0, eleDamage: 15 });
  });

  it("hits harder by a readied backstab's bonus from behind only, crit or not", () => {
    const readied = { ...attacker, critChance: 0, backstabBonus: 100 };
    const behind = rollAttack(readied, victim, undefined, () => 0.5, undefined, true);
    expect(behind).toMatchObject({ isCritical: false, physicalDamage: 20 });
    const front = rollAttack(readied, victim, undefined, () => 0.5, undefined, false);
    expect(front).toMatchObject({ physicalDamage: 10 });
    const crit = { ...readied, critChance: 100, critMultiplier: 2 };
    expect(rollAttack(crit, victim, undefined, () => 0.5, undefined, true)).toMatchObject({
      isCritical: true,
      physicalDamage: 40,
    });
  });

  it("cuts converted fire by fire resistance, not defense", () => {
    const armored = { ...victim, defense: 1000, fireResistance: 50 };
    const hit = rollAttack(attacker, armored, { fireConversion: 100 }, () => 0.5);
    expect(hit).toMatchObject({ physicalDamage: 0, eleDamage: 5 });
  });

  it("reduces damage by defense left after armor pierce, at least 1", () => {
    const result = rollAttack(
      { ...attacker, armorPierce: 10 },
      { ...victim, defense: 20 },
      undefined,
      () => 0.5,
    );
    // 10 defense left against a level 1 attacker stops 10 / (10 + 30) of the damage
    expect(result).toMatchObject({ physicalDamage: 7 });
    const tiny = rollAttack(attacker, { ...victim, defense: 1000 }, undefined, () => 0.5);
    expect(tiny).toMatchObject({ physicalDamage: 1 });
  });

  it("crits with the multiplier", () => {
    const result = rollAttack(
      { ...attacker, critChance: 100, critMultiplier: 2 },
      victim,
      undefined,
      () => 0,
    );
    expect(result).toMatchObject({ isCritical: true, physicalDamage: 20, totalDamage: 20 });
  });

  it("adds attack-spell effects as elemental damage", () => {
    const result = rollAttack(
      attacker,
      { ...victim, fireResistance: 50 },
      { minFireDamage: 5, maxFireDamage: 5 },
      () => 0.5,
    );
    expect(result).toMatchObject({
      eleDamage: 2,
      elements: ["physical", "fire"],
      totalDamage: 12,
    });
  });

  it("adds holy damage from gear, ignoring resistances", () => {
    const result = rollAttack(
      { ...attacker, minHolyDamage: 2, maxHolyDamage: 2 },
      { ...victim, fireResistance: 100, lightResistance: 100 },
      undefined,
      () => 0.5,
    );
    expect(result).toMatchObject({
      eleDamage: 2,
      elements: ["physical", "holy"],
      totalDamage: 12,
    });
  });

  it("rolls dodge, block and crit in that order before anything else", () => {
    const calls: number[] = [];
    let i = 0;
    rollAttack({ ...attacker, critChance: 50 }, victim, undefined, () => {
      calls.push(i++);
      return 0.99;
    });
    expect(calls.length).toBe(3);
  });
});

describe("calculateStealthVisibilityPercent", () => {
  const base = {
    observer: { stats: { level: 1 } },
    player: { stats: { level: 1 } },
    stealthBuff: { level: 1 },
  };
  it("is invisible at a distance and capped at 0.4 up close", () => {
    expect(calculateStealthVisibilityPercent({ ...base, distance: 100 })).toBe(0);
    expect(calculateStealthVisibilityPercent({ ...base, distance: 0 })).toBe(0.4);
  });
  it("lets a much higher level observer see farther", () => {
    const low = calculateStealthVisibilityPercent({ ...base, distance: 60 });
    const high = calculateStealthVisibilityPercent({
      ...base,
      observer: { stats: { level: 30 } },
      distance: 60,
    });
    expect(high).toBeGreaterThan(low);
  });
});
