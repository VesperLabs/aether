import { describe, expect, it } from "vitest";
import {
  breaksCover,
  canCastSpell,
  canHitNpc,
  canHitPlayer,
  checkCastReady,
  SHARED_SPELL_COOLDOWN,
  getAbilityDetails,
  getCastReadiness,
  getSpellFlight,
  getSpellShape,
  getSpellVelocity,
  isBehindCaster,
  isSpellExpired,
  isSpellVictimCandidate,
  getSpell,
  rollSpellCrit,
  rollSpellDamage,
  usesLeftHand,
  usesRightHand,
} from "./index";

describe("checkCastReady", () => {
  const lastCast = { global: 1000, fireball: 1000 };

  it("needs the global cast delay to have passed", () => {
    expect(checkCastReady({ lastCast, castDelay: 300, now: 1200 })).toBe(false);
    expect(checkCastReady({ lastCast, castDelay: 300, now: 1301 })).toBe(true);
  });
  it("adds the spell's own cooldown on top", () => {
    // flame-slash has a base cooldown of 1000
    const casts = { global: 0, "flame-slash": 1000 };
    expect(
      checkCastReady({ spellName: "flame-slash", lastCast: casts, castDelay: 100, now: 2000 }),
    ).toBe(false);
    expect(
      checkCastReady({ spellName: "flame-slash", lastCast: casts, castDelay: 100, now: 2101 }),
    ).toBe(true);
  });
  it("holds every spell for the shared cooldown after any spell, but not a throw", () => {
    const casts = { global: 1000, quake: 1000 };
    const at = (now: number, shared?: boolean) =>
      checkCastReady({ spellName: "fireball", lastCast: casts, castDelay: 100, now, shared });
    expect(at(1000 + SHARED_SPELL_COOLDOWN - 1)).toBe(false);
    expect(at(1000 + SHARED_SPELL_COOLDOWN)).toBe(true);
    expect(at(1001, false)).toBe(true);
  });
  it("treats a spell never cast as ready", () => {
    expect(
      checkCastReady({ spellName: "fireball", lastCast: { global: 0 }, castDelay: 100, now: 500 }),
    ).toBe(true);
  });
});

describe("canCastSpell", () => {
  const base = {
    abilitySlot: 1,
    isStunned: false,
    isDead: false,
    kind: "player",
    activeItemSlots: ["1"],
    abilities: { 1: { base: "fireball", cast: { mpCost: 10 } } },
    stats: { mp: 10, hp: 5, sp: 0, castDelay: 100 },
    lastCast: { global: 0 },
    now: 1000,
    shouldUpdateState: true,
  };

  it("lets an affordable spell through and records the cast", () => {
    expect(canCastSpell(base)).toEqual({
      allowed: true,
      castTimes: { global: 1000, fireball: 1000 },
    });
  });
  it("doesn't start the cooldown for a cast it can't afford", () => {
    const result = canCastSpell({ ...base, stats: { ...base.stats, mp: 9 } });
    expect(result).toEqual({ allowed: false, castTimes: undefined });
  });
  it("doesn't record when only asking", () => {
    expect(canCastSpell({ ...base, shouldUpdateState: false }).castTimes).toBeUndefined();
  });
  it("refuses quietly while stunned, or for a slot that isn't unlocked", () => {
    expect(canCastSpell({ ...base, isStunned: true }).allowed).toBeUndefined();
    expect(canCastSpell({ ...base, activeItemSlots: [] }).allowed).toBeUndefined();
    expect(canCastSpell({ ...base, kind: "npc", activeItemSlots: [] }).allowed).toBe(true);
  });
  it("refuses the dead, and anything still on cooldown", () => {
    expect(canCastSpell({ ...base, isDead: true }).allowed).toBe(false);
    expect(canCastSpell({ ...base, lastCast: { global: 950, fireball: 950 } })).toEqual({
      allowed: false,
    });
  });
  it("chains spells: another spell holds this one back only for the shared cooldown", () => {
    const justCast = 1000 - SHARED_SPELL_COOLDOWN + 50;
    expect(canCastSpell({ ...base, lastCast: { global: justCast, quake: justCast } }).allowed).toBe(
      false,
    );
    const castBefore = 1000 - SHARED_SPELL_COOLDOWN;
    expect(
      canCastSpell({ ...base, lastCast: { global: castBefore, quake: castBefore } }).allowed,
    ).toBe(true);
  });
  it("lets attacks (no slot) through", () => {
    expect(canCastSpell({ ...base, abilitySlot: undefined })).toEqual({ allowed: true });
  });
  it("needs hp to stay above the hp cost", () => {
    const abilities = { 1: { base: "fireball", cast: { hpCost: 5 } } };
    expect(canCastSpell({ ...base, abilities }).allowed).toBe(false);
    expect(canCastSpell({ ...base, abilities, stats: { ...base.stats, hp: 6 } }).allowed).toBe(
      true,
    );
  });
});

describe("getAbilityDetails", () => {
  it("is the attack for no slot, ranged if a ranged weapon is held", () => {
    expect(getAbilityDetails({ hasRangedWeapon: false }, undefined)).toMatchObject({
      spellName: "attack-melee",
      spell: { delivery: { type: "swing" } },
    });
    expect(getAbilityDetails({ hasRangedWeapon: true }, 0).spellName).toBe("attack-ranged");
  });
  it("gives the item with the spell it casts", () => {
    const abilities = { 2: { base: "flame-slash", rank: 3, effects: { minFireDamage: 1 } } };
    expect(getAbilityDetails({ abilities, hasRangedWeapon: false }, 2)).toMatchObject({
      spellName: "flame-slash",
      rank: 3,
      effects: { minFireDamage: 1 },
      spell: { cooldown: 1000 },
    });
  });
  it("swings for an empty slot", () => {
    expect(getAbilityDetails({ abilities: {}, hasRangedWeapon: false }, 5)).toMatchObject({
      spellName: undefined,
      spell: { delivery: { type: "swing" } },
    });
  });
});

describe("spell shape", () => {
  it("falls back to the melee attack for unknown spells", () => {
    expect(getSpell("nope").delivery.type).toBe("swing");
    expect(getSpell("fireball").delivery.type).toBe("projectile");
  });
  it("scales by rank and lasts by distance only when it flies", () => {
    expect(getSpellShape(getSpell("fireball"), 2)).toMatchObject({
      size: 16,
      hitMs: undefined,
      maxDistance: 120,
      scale: 0.35,
    });
    expect(getSpellShape(getSpell("attack-melee"), 3)).toMatchObject({
      hitMs: 120,
      maxDistance: -1,
      scale: 1,
    });
  });
  it("expires travelling spells by distance and others by time", () => {
    const input = { distanceFromSpawn: 10, spawnTime: 0, lifetime: 100, now: 100 };
    expect(isSpellExpired({ ...input, maxDistance: 10 })).toBe(true);
    expect(isSpellExpired({ ...input, maxDistance: 11 })).toBe(false);
    expect(isSpellExpired({ ...input, maxDistance: -1 })).toBe(false);
    expect(isSpellExpired({ ...input, maxDistance: -1, now: 101 })).toBe(true);
  });
  it("computes velocity from the cast angle", () => {
    const v = getSpellVelocity(0, 350);
    expect(v.x).toBe(350);
    expect(v.y).toBe(0);
  });
  it("picks the hand from the action", () => {
    expect(usesLeftHand("attack_left")).toBe(true);
    expect(usesRightHand("stand")).toBe(true);
    expect(usesRightHand("attack_left")).toBe(false);
  });
});

describe("targeting", () => {
  it("players need enemy to hit mobs", () => {
    expect(canHitNpc(["enemy"])).toBe(true);
    expect(canHitNpc(["self"])).toBe(false);
    expect(canHitNpc(undefined)).toBe(false);
  });
  it("hits yourself only with self, outsiders with enemy, party members with ally", () => {
    const hit = (allowedTargets: string[], isSelf: boolean, isPartyMember: boolean) =>
      canHitPlayer({ allowedTargets, isSelf, isPartyMember });
    expect(hit(["enemy"], true, true)).toBe(false);
    expect(hit(["self"], true, true)).toBe(true);
    expect(hit(["enemy"], false, false)).toBe(true);
    expect(hit(["ally"], false, false)).toBe(false);
    expect(hit(["enemy"], false, true)).toBe(false);
    expect(hit(["ally"], false, true)).toBe(true);
  });
  it("skips victims already hit, dead, the caster, or not the target", () => {
    const base = {
      victimId: "v",
      victimIsDead: false,
      hitIds: [],
      allowedTargets: ["enemy"],
      casterId: "c",
    };
    expect(isSpellVictimCandidate(base)).toBe(true);
    expect(isSpellVictimCandidate({ ...base, hitIds: ["v"] })).toBe(false);
    expect(isSpellVictimCandidate({ ...base, victimIsDead: true })).toBe(false);
    expect(isSpellVictimCandidate({ ...base, victimId: "c" })).toBe(false);
    expect(isSpellVictimCandidate({ ...base, victimId: "c", allowedTargets: ["self"] })).toBe(true);
    expect(isSpellVictimCandidate({ ...base, targetId: "other" })).toBe(false);
  });
  it("can't melee what is behind the caster", () => {
    const caster = { x: 10, y: 10 };
    expect(isBehindCaster("up", { x: 10, y: 12 }, caster)).toBe(true);
    expect(isBehindCaster("up", { x: 10, y: 8 }, caster)).toBe(false);
    expect(isBehindCaster("right", { x: 8, y: 10 }, caster)).toBe(true);
    expect(isBehindCaster(undefined, { x: 0, y: 0 }, caster)).toBe(false);
  });
});

describe("spell damage", () => {
  it("scales the whole elemental range by spell power, a percent per point", () => {
    const caster = { spellPower: 50, minFireDamage: 2 };
    const roll = (charge: number) =>
      rollSpellDamage({ minFireDamage: 4, maxFireDamage: 8 }, caster, {}, () => 0, charge);
    // min is (4 + 2 from the caster) × 1.5, max 8 × 1.5
    expect(roll(0).eleDamage).toBe(9);
    expect(roll(1).eleDamage).toBe(12);
    expect(roll(1).elements).toEqual(["fire"]);
  });
  it("a crit leaves a damage the spell lacks at 0", () => {
    expect(
      rollSpellCrit(
        { eleDamage: 4, holyDamage: 0 },
        { critChance: 100, critMultiplier: 2 },
        () => 0,
      ),
    ).toEqual({ isCritical: true, eleDamage: 8, holyDamage: 0 });
  });
  it("crits scale both damages by the multiplier", () => {
    expect(
      rollSpellCrit(
        { eleDamage: 10, holyDamage: 2 },
        { critChance: 100, critMultiplier: 1.5 },
        () => 0,
      ),
    ).toEqual({ isCritical: true, eleDamage: 15, holyDamage: 3 });
    expect(rollSpellCrit({ eleDamage: 10, holyDamage: 2 }, { critChance: 0 }, () => 0)).toEqual({
      isCritical: false,
      eleDamage: 10,
      holyDamage: 2,
    });
  });
});

describe("getCastReadiness", () => {
  it("climbs from 0 after a cast to 1 once the global delay and own cooldown pass", () => {
    const lastCast = { global: 1000, fireball: 1000 };
    expect(getCastReadiness({ lastCast, castDelay: 1000, now: 1500 })).toBe(0.5);
    expect(getCastReadiness({ lastCast, castDelay: 1000, now: 3000 })).toBe(1);
    expect(getCastReadiness({ spellName: "fireball", lastCast, castDelay: 1000, now: 1000 })).toBe(
      0,
    );
  });
});

describe("getSpellFlight", () => {
  const range = (hand: "handLeft" | "handRight") => (hand === "handLeft" ? 100 : 200);

  it("sends arrows as far as the shooting hand's weapon reaches", () => {
    const arrow = getSpell("attack-ranged");
    expect(getSpellFlight(arrow, 0, "attack_left", range)).toEqual({
      velocity: { x: 350, y: 0 },
      maxDistance: 100,
    });
    expect(getSpellFlight(arrow, 0, "attack_right", range)?.maxDistance).toBe(200);
  });
  it("keeps a projectile's own range", () => {
    expect(getSpellFlight(getSpell("fireball"), 0, "cast", range)).toEqual({
      velocity: { x: 300, y: 0 },
      maxDistance: 120,
    });
  });
  it("is null for spells that don't fly", () => {
    expect(getSpellFlight(getSpell("quake"), 0, "cast", range)).toBeNull();
  });
});

describe("breaksCover", () => {
  it("spends stealth and a readied backstab on an attack, never on a buff or a vanish", () => {
    expect(breaksCover(getSpell("fireball"))).toBe(true);
    expect(breaksCover(getSpell("attack-melee"))).toBe(true);
    expect(breaksCover(getSpell("backstab"))).toBe(false);
    expect(breaksCover(getSpell("haste"))).toBe(false);
    expect(breaksCover(getSpell("stealth"))).toBe(false);
  });
});
