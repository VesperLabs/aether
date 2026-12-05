import { DOT_TICK_MS } from "@/content";
import { modifyStat } from "@/rules/combat";
import type { ActiveBuff } from "./rules";

/** How often, in ms, each kind of regeneration ticks. */
const HP_REGEN_INTERVAL = 5000;
const HP_BUFF_REGEN_INTERVAL = 5000;
const MP_REGEN_INTERVAL = 1000;
const POISON_INTERVAL = DOT_TICK_MS.poisonDamage;
const BLEED_INTERVAL = DOT_TICK_MS.bleedDamage;
const BURN_INTERVAL = DOT_TICK_MS.burnDamage;
/** Resting heals this share of max HP each tick on top of `regenHp`: full in about a minute. */
const REST_HEAL_SHARE = 0.08;

export interface RegenTimers {
  lastHpBuffRegen: number;
  lastHpRegen: number;
  lastMpRegen: number;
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
}

/**
 * One tick of regeneration. mp regenerates on its own, hp regenerates with a
 * regeneration buff or while resting (out of combat), and poison, bleed and burn take hp away.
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
  const regenBuff = buffs?.find((b) => ["regeneration"]?.includes(b?.name as string));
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
    change("mp", work.regenMp);
  }

  if (regenBuff && isHealing) {
    if (isHpBuffRegenReady && work.hp < work.maxHp) {
      flags.doHpBuffRegen = true;
      changedTimers.lastHpBuffRegen = now;
      change("hp", regenBuff?.stats?.regenHp || 0);
    }
  }

  if (isResting && isHealing) {
    if (isHpRegenReady && work.hp < work.maxHp) {
      flags.doHpRegen = true;
      changedTimers.lastHpRegen = now;
      change("hp", work.regenHp + Math.ceil((work.maxHp || 0) * REST_HEAL_SHARE));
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
  const hpPerTick = Number(stats.regenHp || 0) + Math.ceil(stats.maxHp * REST_HEAL_SHARE);
  return {
    hp: Math.min(stats.maxHp, stats.hp + hpTicks * hpPerTick),
    mp: Math.min(stats.maxMp, stats.mp + mpTicks * Number(stats.regenMp || 0)),
  };
}
