import { describe, expect, it } from "vitest";
import { rollSpellDamage } from "./damage";

const rng = () => 0.5;
const shuriken = { minDamage: 2, maxDamage: 6 };

describe("rollSpellDamage physical", () => {
  it("deals its own physical range, physical first", () => {
    const hit = rollSpellDamage(shuriken, { level: 1 }, {}, rng, 1);
    expect(hit.eleDamage).toBe(6);
    expect(hit.elements).toEqual(["physical"]);
  });
  it("scales with dexterity, never spell power or the weapon in hand", () => {
    const caster = { level: 1, dexterity: 50, spellPower: 100, minDamage: 40, maxDamage: 40 };
    expect(rollSpellDamage(shuriken, caster, {}, rng, 1).eleDamage).toBe(9);
  });
  it("scales with strength instead for a spell that names it (a thrown axe)", () => {
    const caster = { level: 1, dexterity: 50, strength: 100 };
    expect(rollSpellDamage(shuriken, caster, {}, rng, 1, "strength").eleDamage).toBe(12);
  });
  it("is cut by the victim's defense", () => {
    const hit = rollSpellDamage(shuriken, { level: 1 }, { defense: 1000 }, rng, 1);
    expect(hit.eleDamage).toBeLessThan(6);
  });
  it("leaves an elemental spell as it was", () => {
    const hit = rollSpellDamage({ minFireDamage: 4, maxFireDamage: 4 }, { level: 1 }, {}, rng, 1);
    expect(hit.elements).toEqual(["fire"]);
  });
});
