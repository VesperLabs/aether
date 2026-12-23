import { describe, expect, it } from "vitest";
import {
  expireUnfitBuffs,
  addBuffBonuses,
  applyBuff,
  checkResting,
  createBuff,
  dispelBuffsByProperty,
  expireBuffByName,
  expireBuffs,
  getBuff,
  hasBuff,
  runRegen,
  type ActiveBuff,
  type RegenTimers,
} from "./index";

const NOW = 100000;

describe("hasBuff and getBuff", () => {
  const buffs = [{ name: "haste" }, { name: "rest" }];
  it("find buffs by name", () => {
    expect(hasBuff(buffs, "rest")).toBe(true);
    expect(hasBuff(buffs, "stun")).toBe(false);
    expect(getBuff(buffs, "haste")).toBe(buffs[0]);
    expect(getBuff(undefined, "haste")).toBeUndefined();
  });
});

describe("createBuff", () => {
  it("is null for unknown buffs", () => {
    expect(createBuff({ name: "nope", level: 1, now: NOW })).toBeNull();
  });
  it("copies the definition with name, level and spawn time", () => {
    const buff = createBuff({ name: "haste", level: 2, now: NOW });
    expect(buff).toMatchObject({
      name: "haste",
      level: 2,
      spawnTime: NOW,
      duration: 10000,
      stats: { walkSpeed: 25 },
      percentStats: { attackDelay: -18, castDelay: -18 },
    });
  });
  it("grows each value by its perLevel step", () => {
    expect(createBuff({ name: "evasion", level: 3, now: NOW })?.stats?.dodgeChance).toBe(35);
    expect(createBuff({ name: "slow", level: 3, now: NOW })).toMatchObject({
      duration: 4000,
      stats: { walkSpeed: -25 },
    });
    expect(createBuff({ name: "protein", level: 2, now: NOW })?.stats?.regenHp).toBe(6);
    expect(createBuff({ name: "poison", level: 3, now: NOW })?.duration).toBe(10000);
  });
  it("makes regeneration stronger with the caster's spell power", () => {
    expect(
      createBuff({ name: "regeneration", level: 1, casterSpellPower: 23, now: NOW })?.stats,
    ).toEqual({
      healPercent: 1.5,
      healHp: 4,
    });
    expect(createBuff({ name: "regeneration", level: 1, now: NOW })?.stats).toEqual({
      healPercent: 1.5,
    });
  });
  it("scales regeneration with its level, then adds the caster's spell power", () => {
    expect(
      createBuff({ name: "regeneration", level: 2, casterSpellPower: 10, now: NOW })?.stats,
    ).toEqual({ healPercent: 2, healHp: 2 });
  });
  it("doesn't change the content definition", () => {
    createBuff({ name: "regeneration", level: 1, casterSpellPower: 50, now: NOW });
    expect(createBuff({ name: "regeneration", level: 1, now: NOW })?.stats).toEqual({
      healPercent: 1.5,
    });
  });
});

describe("applyBuff and dispel", () => {
  it("replaces a buff of the same name", () => {
    const old: ActiveBuff = { name: "haste", level: 1 };
    const next: ActiveBuff = { name: "haste", level: 2 };
    expect(applyBuff([old, { name: "rest" }], next)).toEqual([{ name: "rest" }, next]);
  });
  it("flags buffs by property without changing the originals", () => {
    const buffs = [{ name: "rest", dispelInCombat: true }, { name: "haste" }];
    const result = dispelBuffsByProperty(buffs, "dispelInCombat");
    expect(result.map((b) => b.isExpired)).toEqual([true, undefined]);
    expect(buffs[0]).not.toHaveProperty("isExpired");
  });
  it("flags buffs by name", () => {
    expect(expireBuffByName([{ name: "stealth" }, { name: "rest" }], "stealth")[0].isExpired).toBe(
      true,
    );
  });
});

describe("expireBuffs", () => {
  const buff = (name: string, duration: number, age: number, extra = {}): ActiveBuff => ({
    name,
    duration,
    spawnTime: NOW - age,
    ...extra,
  });

  it("removes timed out and flagged buffs, keeps unlimited ones", () => {
    const { buffs, changed, ranOut } = expireBuffs(
      [
        buff("a", 1000, 2000),
        buff("b", -1, 99999),
        buff("c", 1000, 10),
        buff("d", 5000, 1, { isExpired: true }),
      ],
      NOW,
    );
    expect(buffs.map((b) => b.name)).toEqual(["b", "c"]);
    expect(changed).toBe(true);
    /* Only the one that timed out ran out: a dispelled buff never runs its hook */
    expect(ranOut.map((b) => b.name)).toEqual(["a"]);
  });
  it("reports no change when nothing expires", () => {
    expect(expireBuffs([buff("a", 1000, 10)], NOW).changed).toBe(false);
  });
  it("removes everything when forced", () => {
    expect(expireBuffs([buff("a", -1, 0)], NOW, true)).toEqual({
      buffs: [],
      changed: true,
      ranOut: [],
    });
    expect(expireBuffs([], NOW, true).changed).toBe(false);
  });
  it("removes neighbouring expired buffs in the same call", () => {
    const buffs = [buff("a", 10, 100), buff("b", 10, 100), buff("c", 10, 100)];
    expect(expireBuffs(buffs, NOW)).toMatchObject({ buffs: [], changed: true });
  });
});

describe("checkResting", () => {
  it("starts resting when out of combat and not poisoned", () => {
    expect(checkResting([], 0, 6000)).toEqual({ shouldAddRest: true, isResting: true });
  });
  it("doesn't while in combat, poisoned, or already resting", () => {
    expect(checkResting([], 5000, 6000).shouldAddRest).toBe(false);
    expect(checkResting([{ name: "poison" }], 0, 6000).shouldAddRest).toBe(false);
    expect(checkResting([{ name: "bleed" }], 0, 6000).shouldAddRest).toBe(false);
    expect(checkResting([{ name: "rest" }], 0, 6000)).toEqual({
      shouldAddRest: false,
      isResting: true,
    });
  });
});

describe("runRegen", () => {
  const timers = (ago: number): RegenTimers => ({
    lastHpBuffRegen: NOW - ago,
    lastHpRegen: NOW - ago,
    lastMpRegen: NOW - ago,
    lastBuffPoison: NOW - ago,
    lastBuffBleed: NOW - ago,
    lastBuffBurn: NOW - ago,
  });
  const stats = {
    hp: 5,
    maxHp: 10,
    mp: 1,
    maxMp: 3,
    regenHp: 2,
    regenMp: 1,
  };
  const run = (overrides = {}) =>
    runRegen({ isDead: false, buffs: [], stats, timers: timers(10000), now: NOW, ...overrides });

  it("regenerates mp on its own", () => {
    const result = run({ stats: { ...stats, maxMp: 300, mp: 1 } });
    expect(result.flags).toMatchObject({ doMpRegen: true, doHpRegen: false });
    /* 1% of 300 max mp */
    expect(result.stats).toEqual({ mp: 4 });
    expect(result.timers).toEqual({ lastMpRegen: NOW, mpRegenCarry: 0 });
  });
  it("carries a fraction of an mp over, never rounding a small pool up to 1 a tick", () => {
    /* 1% of 50 max mp is half an mp a second */
    const small = { ...stats, maxMp: 50, mp: 10 };
    const first = run({ stats: small });
    expect(first.stats.mp).toBeUndefined();
    expect(first.timers.mpRegenCarry).toBe(0.5);
    const second = run({ stats: small, timers: { ...timers(10000), mpRegenCarry: 0.5 } });
    expect(second.stats.mp).toBe(11);
    expect(second.timers.mpRegenCarry).toBe(0);
  });
  it("carries a fraction of an hp over, for rest and heal-over-time alike", () => {
    /* 2% of 75 max hp is 1.5 a rest tick; 1% of it from regeneration is 0.75 */
    const hurt = { ...stats, hp: 10, maxHp: 75 };
    const rest = run({ buffs: [{ name: "rest" }], stats: hurt });
    expect(rest.stats.hp).toBe(11);
    expect(rest.timers.hpRegenCarry).toBe(0.5);
    const regen = run({
      buffs: [{ name: "regeneration", stats: { healPercent: 1 } }],
      stats: hurt,
    });
    expect(regen.stats.hp).toBeUndefined();
    expect(regen.buffHealed).toBe(0);
    expect(regen.timers.hpBuffRegenCarry).toBe(0.75);
  });
  it("waits for each interval", () => {
    expect(run({ timers: timers(500) }).flags.doMpRegen).toBe(false);
  });
  it("regenerates hp while resting, and from a regeneration buff", () => {
    expect(run({ buffs: [{ name: "rest" }], stats: { ...stats, maxHp: 100 } }).stats.hp).toBe(7);
    const both = run({
      buffs: [{ name: "rest" }, { name: "regeneration", stats: { healHp: 1 } }],
      stats: { ...stats, maxHp: 100 },
    });
    expect(both.stats.hp).toBe(8);
    expect(both.flags).toMatchObject({ doHpRegen: true, doHpBuffRegen: true });
  });
  it("heals regenHp percent of max hp per rest tick, more with food", () => {
    const fed = { ...stats, maxHp: 100, hp: 10, regenHp: 2 + 6 };
    expect(run({ buffs: [{ name: "rest" }], stats: fed }).stats.hp).toBe(10 + 8);
  });
  it("regeneration heals in combat, without the rest tick", () => {
    const buff = { name: "regeneration", stats: { healPercent: 1, healHp: 2 } };
    const result = run({ buffs: [buff], stats: { ...stats, hp: 10, maxHp: 300 } });
    expect(result.stats.hp).toBe(10 + 3 + 2);
    expect(result.flags).toMatchObject({ doHpRegen: false, doHpBuffRegen: true });
  });
  it("poison takes hp and puts the character in combat", () => {
    const result = run({ buffs: [{ name: "poison", stats: { poisonDamage: 2 } }] });
    expect(result.stats.hp).toBe(3);
    expect(result.enteredCombat).toBe(true);
    expect(result.flags.doBuffPoison).toBe(true);
  });
  it("bleed takes hp and puts the character in combat", () => {
    const result = run({ buffs: [{ name: "bleed", stats: { bleedDamage: 2 } }] });
    expect(result.stats.hp).toBe(3);
    expect(result.enteredCombat).toBe(true);
    expect(result.flags.doBuffBleed).toBe(true);
    expect(result.timers.lastBuffBleed).toBe(NOW);
  });
  it("burn takes hp and puts the character in combat", () => {
    const result = run({ buffs: [{ name: "burn", stats: { burnDamage: 2 } }] });
    expect(result.stats.hp).toBe(3);
    expect(result.enteredCombat).toBe(true);
    expect(result.flags.doBuffBurn).toBe(true);
    expect(result.timers.lastBuffBurn).toBe(NOW);
  });
  it("still burns while not healing (running away hurt), but heals nothing", () => {
    const result = run({
      isHealing: false,
      buffs: [{ name: "rest" }, { name: "burn", stats: { burnDamage: 2 } }],
    });
    expect(result.stats.hp).toBe(3);
    expect(result.flags.doHpRegen).toBe(false);
  });
  it("does nothing for the dead", () => {
    const result = run({ isDead: true, buffs: [{ name: "rest" }] });
    expect(result.flags).toEqual({
      doHpRegen: false,
      doHpBuffRegen: false,
      doMpRegen: false,
      doBuffPoison: false,
      doBuffBleed: false,
      doBuffBurn: false,
    });
    expect(result.stats).toEqual({});
  });
  it("doesn't change its input", () => {
    run({ buffs: [{ name: "rest" }] });
    expect(stats.hp).toBe(5);
  });
});

describe("addBuffBonuses", () => {
  it("adds flat and percent bonuses, including a buff with only percentStats", () => {
    const buffs: ActiveBuff[] = [{ stats: { strength: 2 } }, { percentStats: { strength: 10 } }];
    expect(addBuffBonuses(buffs, { strength: 5 }, { strength: 0 })).toEqual({
      baseStats: { strength: 7 },
      percentStats: { strength: 10 },
    });
  });
});

describe("expireUnfitBuffs", () => {
  const backstab = { name: "backstab" };
  const holding = (base: string) => ({ visibleEquipment: { handRight: { type: "weapon", base } } });
  it("keeps a readied backstab while a dagger or katar is held", () => {
    const buffs = [backstab];
    expect(expireUnfitBuffs(buffs, holding("dagger"))).toBe(buffs);
    expect(expireUnfitBuffs(buffs, holding("fist"))).toBe(buffs);
  });
  it("expires it once neither is held, leaving other buffs be", () => {
    const [stab, haste] = expireUnfitBuffs([backstab, { name: "haste" }], holding("sword"));
    expect(stab?.isExpired).toBe(true);
    expect(haste?.isExpired).toBeUndefined();
  });
});
