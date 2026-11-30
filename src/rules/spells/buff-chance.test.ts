import { describe, expect, it } from "vitest";
import { ITEM_CATALOG, ItemBuilder, PREVIEW_DICE } from "@/content";
import { getAbilityDetails, getCastTime, isChargedAbility } from "./cast";
import { rollSpellBuff, rollSpellDamage } from "./damage";

describe("rollSpellBuff", () => {
  it("always lands without a chance", () => {
    expect(rollSpellBuff(undefined, () => 0.99)).toBe(true);
  });
  it("lands only on a roll within the chance", () => {
    expect(rollSpellBuff(25, () => 0.1)).toBe(true);
    expect(rollSpellBuff(25, () => 0.9)).toBe(false);
  });
  it("scales the chance by the cast's charge, as a swing scales its procs", () => {
    expect(rollSpellBuff(25, () => 0.1, 0)).toBe(false);
    expect(rollSpellBuff(25, () => 0.1, 1)).toBe(true);
  });
  it("carries Fireball's burn chance onto the built item and every tier", () => {
    expect(
      (ItemBuilder.buildItem(PREVIEW_DICE, "fireball") as { buffChance?: number }).buffChance,
    ).toBe(25);
    expect(ITEM_CATALOG.fireball3.buffChance).toBe(25);
  });
});

describe("rollSpellDamage", () => {
  const effects = { minFireDamage: 2, maxFireDamage: 10 };
  it("hits for its min on a tap and its max on a full charge", () => {
    expect(rollSpellDamage(effects, {}, {}, () => 0.5, 0).eleDamage).toBe(2);
    expect(rollSpellDamage(effects, {}, {}, () => 0.5, 1).eleDamage).toBe(10);
  });
});

describe("isChargedAbility", () => {
  it("charges spells that do damage, not buffs", () => {
    expect(isChargedAbility(ITEM_CATALOG.fireball)).toBe(true);
    expect(isChargedAbility(ITEM_CATALOG.haste)).toBe(false);
  });
});

describe("getCastTime", () => {
  const withSpell = (base: string) =>
    getAbilityDetails(
      { abilities: { 1: ITEM_CATALOG[base as "fireball"] }, hasRangedWeapon: false },
      1,
    );
  it("charges a spell over its own cast time", () => {
    expect(getCastTime(withSpell("fireball"), { chargeTime: 2000 })).toBe(800);
  });
  it("charges a weapon spell at the weapon's pace", () => {
    expect(getCastTime(withSpell("flameSlash"), { chargeTime: 600, chargeSpeed: 50 })).toBe(400);
  });
});
