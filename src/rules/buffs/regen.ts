import { DOT_TICK_MS, HEAL_TICK_MS, REST_TICK_MS } from "@/content";
import { modifyStat } from "@/rules/combat";
import { BASE_REGEN_HP, BASE_REGEN_MP } from "@/rules/stats";
import type { ActiveBuff } from "./rules";

/** How often, in ms, each kind of regeneration ticks. */
const HP_REGEN_INTERVAL = REST_TICK_MS;
const HP_BUFF_REGEN_INTERVAL = HEAL_TICK_MS;
const MP_REGEN_INTERVAL = 1000;
const POISON_INTERVAL = DOT_TICK_MS.poisonDamage;
const BLEED_INTERVAL = DOT_TICK_MS.bleedDamage;
const BURN_INTERVAL = DOT_TICK_MS.burnDamage;

/** Buffs that heal every `HEAL_TICK_MS`, in or out of combat: a regeneration, a bandage being wound. */
const HEAL_OVER_TIME_BUFFS = ["regeneration", "bandaged"];

/** The heal-over-time buff a character wears, if any. */
export function findHealOverTimeBuff<T extends { name?: string }>(buffs: T[] | undefined) {
  return buffs?.find((b) => HEAL_OVER_TIME_BUFFS.includes(b?.name as string));
}

/** What one tick of a heal-over-time buff heals: `healPercent` of max hp plus flat `healHp`. */
function buffHealPerTick(
  buff: { stats?: Record<string, any> } | undefined,
  stats: { maxHp?: number },
): number {
  const percent = Number(buff?.stats?.healPercent || 0);
  const flat = Number(buff?.stats?.healHp || 0);
  return flat + (Number(stats.maxHp || 0) * percent) / 100;
}

/**
 * What one mp tick (every second, in or out of combat) brings back: exactly `regenMp` percent of
 * max mp, fractions and all. Only whole mp is given; the rest carries to the next tick
 * (`mpRegenCarry`), so a small pool regenerates as slowly as its percent says, not 1 a second.
 */
function mpRegenPerTick(stats: { maxMp?: number; regenMp?: number }): number {
  const percent = Number(stats.regenMp ?? BASE_REGEN_MP);
  return (Number(stats.maxMp || 0) * percent) / 100;
}

/**
 * What one rest tick heals: `regenHp` percent of max hp. Vitality, gear and food all add
 * to `regenHp`. The tooltips show this same number.
 */
export function restHealPerTick(stats: { maxHp?: number; regenHp?: number }): number {
  const percent = Number(stats.regenHp ?? BASE_REGEN_HP);
  return (Number(stats.maxHp || 0) * percent) / 100;
}

/**
 * Splits what a tick regenerates, plus the fraction `carried` from the last, into the whole points
 * to give now and the fraction to carry on: regen runs at exactly its percent, never rounded up.
 */
function takeWhole(carried: number | undefined, exact: number) {
  const total = (carried ?? 0) + exact;
  const whole = Math.floor(total);
  return { whole, carry: total - whole };
}

export interface RegenTimers {
  lastHpBuffRegen: number;
  lastHpRegen: number;
  lastMpRegen: number;
  /** The fraction of a point regenerated but not yet given, carried to each one's next tick. */
  mpRegenCarry?: number;
  hpRegenCarry?: number;
  hpBuffRegenCarry?: number;
  lastBuffPoison: number;
  lastBuffBleed: number;
  lastBuffBurn: number;
}

export interface RegenInput {
  isDead: boolean;
  buffs: ActiveBuff[] | undefined;
  stats: Record<string, any>;
  timers: RegenTimers;
  now: number;
  /** False while running away hurt: no hp comes back, but poison, bleed and burn still tick. */
  isHealing?: boolean;
}

interface RegenFlags {
  doHpRegen: boolean;
  doHpBuffRegen: boolean;
  doMpRegen: boolean;
  doBuffPoison: boolean;
  doBuffBleed: boolean;
  doBuffBurn: boolean;
}

export interface RegenResult {
  /** Which ticks happened (the client plays an effect for each). */
  flags: RegenFlags;
  /** New `hp` and `mp`, only the ones that changed. */
  stats: { hp?: number; mp?: number };
  /** Timers to store, only the ones that ticked. */
  timers: Partial<RegenTimers>;
  /** Poison, bleed or burn ticked: the character counts as in combat now, so combat-dispelled buffs go. */
  enteredCombat: boolean;
  /** Whole hp a heal-over-time buff gave this tick, for the client's number. */
  buffHealed?: number;
}

/**
 * One tick of regeneration. mp regenerates on its own, hp regenerates with a
 * regeneration buff (even in combat) or while resting (out of combat), and poison, bleed and burn take hp away.
 * Dead characters don't tick. Nothing is changed: the result says what to store.
 */
export function runRegen({
  isDead,
  buffs,
  stats,
  timers,
  now,
  isHealing = true,
}: RegenInput): RegenResult {
  const isResting = buffs?.some((b) => ["rest"]?.includes(b?.name as string));
  const regenBuff = findHealOverTimeBuff(buffs);
  const poisonBuff = buffs?.find((b) => ["poison"]?.includes(b?.name as string));
  const isHpBuffRegenReady = now - timers.lastHpBuffRegen > HP_BUFF_REGEN_INTERVAL;
  const isHpRegenReady = now - timers.lastHpRegen > HP_REGEN_INTERVAL;
  const isMpRegenReady = now - timers.lastMpRegen > MP_REGEN_INTERVAL;
  const isBuffPoisonReady = now - timers.lastBuffPoison > POISON_INTERVAL;
  const bleedBuff = buffs?.find((b) => b?.name === "bleed");
  const isBuffBleedReady = now - timers.lastBuffBleed > BLEED_INTERVAL;
  const burnBuff = buffs?.find((b) => b?.name === "burn");
  const isBuffBurnReady = now - timers.lastBuffBurn > BURN_INTERVAL;

  const flags: RegenFlags = {
    doHpRegen: false,
    doHpBuffRegen: false,
    doMpRegen: false,
    doBuffPoison: false,
    doBuffBleed: false,
    doBuffBurn: false,
  };
  const changedTimers: Partial<RegenTimers> = {};
  const result: RegenResult = { flags, stats: {}, timers: changedTimers, enteredCombat: false };
  if (isDead) return result;

  const work = { ...stats };
  const change = (key: "hp" | "mp", amount: unknown) => {
    const value = modifyStat(work, key, amount);
    if (value !== undefined) work[key] = value;
  };

  if (isMpRegenReady && work.mp < work.maxMp) {
    flags.doMpRegen = true;
    changedTimers.lastMpRegen = now;
    const { whole, carry } = takeWhole(timers.mpRegenCarry, mpRegenPerTick(work));
    changedTimers.mpRegenCarry = carry;
    if (whole > 0) change("mp", whole);
  }

  if (regenBuff && isHealing) {
    if (isHpBuffRegenReady && work.hp < work.maxHp) {
      flags.doHpBuffRegen = true;
      changedTimers.lastHpBuffRegen = now;
      const { whole, carry } = takeWhole(timers.hpBuffRegenCarry, buffHealPerTick(regenBuff, work));
      changedTimers.hpBuffRegenCarry = carry;
      result.buffHealed = whole;
      if (whole > 0) change("hp", whole);
    }
  }

  if (isResting && isHealing) {
    if (isHpRegenReady && work.hp < work.maxHp) {
      flags.doHpRegen = true;
      changedTimers.lastHpRegen = now;
      const { whole, carry } = takeWhole(timers.hpRegenCarry, restHealPerTick(work));
      changedTimers.hpRegenCarry = carry;
      if (whole > 0) change("hp", whole);
    }
  }

  if (poisonBuff) {
    if (isBuffPoisonReady) {
      flags.doBuffPoison = true;
      changedTimers.lastBuffPoison = now;
      result.enteredCombat = true;
      change("hp", -(poisonBuff?.stats?.poisonDamage || 0));
    }
  }

  if (bleedBuff && isBuffBleedReady) {
    flags.doBuffBleed = true;
    changedTimers.lastBuffBleed = now;
    result.enteredCombat = true;
    change("hp", -(bleedBuff?.stats?.bleedDamage || 0));
  }

  if (burnBuff && isBuffBurnReady) {
    flags.doBuffBurn = true;
    changedTimers.lastBuffBurn = now;
    result.enteredCombat = true;
    change("hp", -(burnBuff?.stats?.burnDamage || 0));
  }

  for (const key of ["hp", "mp"] as const) {
    if (!Object.is(work[key], stats[key])) result.stats[key] = work[key];
  }
  return result;
}

/**
 * What a resting character heals over `elapsedMs` it wasn't ticked for (an NPC in a room nobody
 * was in): the hp and mp ticks it would have had, each capped at its max.
 */
export function catchUpRegen(
  stats: {
    hp: number;
    maxHp: number;
    mp: number;
    maxMp: number;
    regenHp?: number;
    regenMp?: number;
  },
  elapsedMs: number,
): { hp: number; mp: number } {
  const hpTicks = Math.floor(Math.max(0, elapsedMs) / HP_REGEN_INTERVAL);
  const mpTicks = Math.floor(Math.max(0, elapsedMs) / MP_REGEN_INTERVAL);
  const hpPerTick = restHealPerTick(stats);
  return {
    hp: Math.min(stats.maxHp, stats.hp + Math.floor(hpTicks * hpPerTick)),
    mp: Math.min(stats.maxMp, stats.mp + Math.floor(mpTicks * mpRegenPerTick(stats))),
  };
}
