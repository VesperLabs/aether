import { describe, expect, it } from "vitest";
import { findSuitableAbility, pickWeaponStrike } from "./abilities";
import { getSpellBand } from "./reach";

describe("an NPC's spell choice", () => {
  it("works through the spells it knows, the one cast longest ago first", () => {
    const fire = getSpellBand("fireball")!;
    const water = getSpellBand("waterball")!;
    const distance = Math.max(fire.min, water.min) + 1;
    expect(distance).toBeLessThanOrEqual(Math.min(fire.max, water.max));
    const choose = (lastCast: Record<string, number>) =>
      findSuitableAbility(
        {
          self: { x: 0, y: 0 },
          target: { x: distance, y: 0 },
          abilities: { "1": { base: "fireball" }, "2": { base: "waterball" } },
          buffs: [],
          lastCast,
          now: 100_000,
        },
        () => 0.5,
      ).abilitySlot;
    expect(choose({})).toBe("1");
    expect(choose({ fireball: 50_000, global: 50_000 })).toBe("2");
    expect(choose({ fireball: 40_000, waterball: 50_000, global: 50_000 })).toBe("1");
  });

  it("charges flame slash into a swing only once its cooldown is up, like drawing a bow", () => {
    const pick = (lastCast: Record<string, number>) =>
      pickWeaponStrike({
        self: { x: 0, y: 0 },
        abilities: { "1": { base: "fireball" }, "2": { base: "flame-slash" } },
        buffs: [],
        lastCast,
        now: 100_000,
      });
    expect(pick({})).toBe("2");
    expect(pick({ "flame-slash": 99_500, global: 99_500 })).toBeUndefined();
    expect(pick({ "flame-slash": 98_000, global: 98_000 })).toBe("2");
  });

  it("never casts flame slash: it only comes in a swing", () => {
    const slot = findSuitableAbility(
      {
        self: { x: 0, y: 0 },
        target: { x: 10, y: 0 },
        abilities: { "1": { base: "flame-slash" } },
        buffs: [],
        lastCast: {},
        now: 100_000,
      },
      () => 0.5,
    ).abilitySlot;
    expect(slot).toBeUndefined();
  });

  it("buffs itself now and then while idle, never mid-fight nor while the buff lasts", () => {
    const choose = (buffs: { name: string }[], target: { x: number; y: number } | null, roll = 0) =>
      findSuitableAbility(
        {
          self: { x: 0, y: 0 },
          target,
          abilities: { "1": { base: "brute" } },
          buffs: buffs as never,
          lastCast: {},
          now: 100_000,
        },
        () => roll,
      ).abilitySlot;
    expect(choose([], null)).toBe("1");
    expect(choose([{ name: "brute" }], null)).toBeUndefined();
    expect(choose([], { x: 60, y: 0 })).toBeUndefined();
    /* Only now and then (this roll misses) */
    expect(choose([], null, 0.99)).toBeUndefined();
  });

  it("puts on no stealth unless its player sneaks, nor in a fight", () => {
    const choose = (isOnTheMove: boolean, target: { x: number; y: number } | null) =>
      findSuitableAbility(
        {
          self: { x: 0, y: 0 },
          target,
          abilities: { "1": { base: "stealth" } },
          buffs: [],
          lastCast: {},
          now: 100_000,
          pace: { isOnTheMove },
        },
        () => 0,
      ).abilitySlot;
    expect(choose(false, null)).toBeUndefined();
    expect(choose(true, null)).toBeUndefined();
    expect(choose(false, { x: 60, y: 0 })).toBeUndefined();
  });

  it("goes into stealth with its sneaking player, not on a whim", () => {
    const choose = (leadSneaking: boolean) =>
      findSuitableAbility(
        {
          self: { x: 0, y: 0 },
          target: null,
          abilities: { "1": { base: "stealth" } },
          buffs: [],
          lastCast: {},
          now: 100_000,
          pace: { leadSneaking },
        },
        /* A roll that never casts on a whim */
        () => 0.99,
      ).abilitySlot;
    expect(choose(true)).toBe("1");
    expect(choose(false)).toBeUndefined();
  });
});

describe("casting point blank", () => {
  const atTen = (pointBlank: boolean) =>
    findSuitableAbility(
      {
        self: { x: 0, y: 0 },
        target: { x: 10, y: 0 },
        abilities: { "1": { base: "fireball" } },
        buffs: [],
        lastCast: {},
        now: 100_000,
        pointBlank,
      },
      () => 0.5,
    ).abilitySlot;

  it("a hunter casts its ball at a foe right up against it, as a player can", () => {
    expect(atTen(true)).toBe("1");
  });

  it("a mob holds its ball until the foe is out at the band's least range", () => {
    expect(atTen(false)).toBeUndefined();
  });
});
