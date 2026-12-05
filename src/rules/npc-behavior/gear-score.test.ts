import { describe, expect, it } from "vitest";
import { gearScore } from "./gear-score";

describe("gearScore", () => {
  it("counts what the stats give, never the price", () => {
    const robe = { stats: { defense: 3, maxMp: 2 }, cost: 999 };
    const plate = { stats: { defense: 6 }, cost: 1 };
    expect(gearScore(plate)).toBeGreaterThan(gearScore(robe));
  });

  it("counts open slots as room to get better", () => {
    const plain = { stats: { defense: 6 }, mods: [null] };
    const roomy = { stats: { defense: 6 }, mods: [null, null, null] };
    expect(gearScore(roomy)).toBeGreaterThan(gearScore(plain));
  });

  it("values spell power over weapon damage for a caster, and the other way for a warrior", () => {
    const sword = { stats: { minDamage: 3, maxDamage: 6, attackDelay: 1000 } };
    const wand = { stats: { minDamage: 1, maxDamage: 2, spellPower: 3, attackDelay: 1000 } };
    expect(gearScore(wand, "mage")).toBeGreaterThan(gearScore(sword, "mage"));
    expect(gearScore(sword, "warrior")).toBeGreaterThan(gearScore(wand, "warrior"));
  });
});
