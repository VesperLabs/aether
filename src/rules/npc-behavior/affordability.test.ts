import { describe, expect, it } from "vitest";
import { findSuitableAbility, getNextSpellBand } from "./abilities";
import { NOW } from "./behavior-fixtures";

/** NPCs pay for spells as players do, so they only pick what they can afford. */
describe("affordability", () => {
  const fireball = { base: "fireball", cast: { mpCost: 4 } };
  const choice = (mp: number) => ({
    self: { x: 0, y: 0 },
    target: { x: 80, y: 0 },
    abilities: { 1: fireball },
    buffs: [],
    lastCast: { global: NOW - 10_000 },
    castDelay: 300,
    now: NOW,
    stats: { hp: 50, mp },
  });

  it("an NPC with too little mp doesn't cast, and doesn't move to cast either", () => {
    expect(findSuitableAbility(choice(0), () => 0.99).abilitySlot).toBeUndefined();
    expect(getNextSpellBand(choice(0))).toBeUndefined();
  });

  it("casts once its mp is back", () => {
    expect(findSuitableAbility(choice(4), () => 0.99).abilitySlot).toBe("1");
    expect(getNextSpellBand(choice(4))).toBeDefined();
  });
});
