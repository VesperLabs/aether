import { buffAtLevel, buffList } from "@/content";
import { hasVisibleWeaponType, isOutOfCombat, type WeaponHolder } from "@/rules/combat";

/** A buff on a character, as stored on it. Only the fields the buff rules read are named. */
export interface ActiveBuff {
  name?: string;
  duration?: number;
  level?: number;
  spawnTime?: number;
  isExpired?: boolean;
  stats?: Record<string, any>;
  percentStats?: Record<string, any>;
  [property: string]: any;
}

export function hasBuff(buffs: ActiveBuff[] | undefined, name: string): boolean {
  return buffs?.some((b) => b?.name === name) as boolean;
}

export function getBuff(buffs: ActiveBuff[] | undefined, name: string): ActiveBuff | undefined {
  return buffs?.find((b) => b?.name === name);
}

export interface CreateBuffInput {
  name: string;
  level: number;
  /** The caster's spell power. Regeneration heals more the stronger its caster. */
  casterSpellPower?: number | string;
  now: number;
}

/** Builds a buff from its content definition, scaled by level. `null` for an unknown buff. */
export function createBuff({
  name,
  level,
  casterSpellPower,
  now,
}: CreateBuffInput): ActiveBuff | null {
  const definition = (buffList as Record<string, any>)?.[name];
  const buff = definition ? JSON.parse(JSON.stringify(definition)) : null;
  if (!buff) return null;

  const { duration, stats, percentStats } = buffAtLevel(definition, level);

  if (name === "regeneration") {
    const bonus = Math.floor(Number(casterSpellPower || 0) / 5);
    if (bonus > 0) stats.healHp = Number(stats.healHp || 0) + bonus;
  }

  return {
    ...buff,
    name,
    duration,
    level,
    stats,
    percentStats,
    spawnTime: now,
  };
}

/** The buffs with `buff` added. A buff of the same name is replaced, not stacked. */
export function applyBuff(buffs: ActiveBuff[], buff: ActiveBuff): ActiveBuff[] {
  return [...buffs.filter((b) => b?.name !== buff.name), buff];
}

/** Flags every buff whose `prop` is `value` as expired (it is removed on the next expiry check). */
export function dispelBuffsByProperty(
  buffs: ActiveBuff[],
  prop: string,
  value: unknown = true,
): ActiveBuff[] {
  return buffs.map((buff) => (buff?.[prop] === value ? { ...buff, isExpired: true } : buff));
}

/** Flags every buff with this name as expired. */
export function expireBuffByName(buffs: ActiveBuff[], name: string): ActiveBuff[] {
  return buffs.map((buff) => (buff?.name === name ? { ...buff, isExpired: true } : buff));
}

export interface ExpireBuffsResult {
  buffs: ActiveBuff[];
  /** True if any buff was removed. */
  changed: boolean;
  /** The buffs that ran out on their own this time: not dispelled, not forced off. */
  ranOut: ActiveBuff[];
}

/**
 * Removes buffs that timed out (a duration of -1 or less never times out) or were flagged expired.
 * `force` removes them all.
 */
export function expireBuffs(buffs: ActiveBuff[], now: number, force = false): ExpireBuffsResult {
  if (force && buffs?.length > 0) return { buffs: [], changed: true, ranOut: [] };
  const remaining: ActiveBuff[] = [];
  const ranOut: ActiveBuff[] = [];
  for (const buff of buffs) {
    const limitedBuff = (buff.duration as number) > 0;
    const isTimedOut = limitedBuff && now - (buff.spawnTime as number) > (buff.duration as number);
    if (buff?.isExpired) continue;
    if (isTimedOut) ranOut.push(buff);
    else remaining.push(buff);
  }
  return { buffs: remaining, changed: remaining.length !== buffs.length, ranOut };
}

export interface RestingResult {
  /** Rest should be added now. */
  shouldAddRest: boolean;
  isResting: boolean;
}

/** A character that is out of combat, and not poisoned, bleeding or burning, starts resting. */
export function checkResting(
  buffs: ActiveBuff[] | undefined,
  lastCombat: number,
  now: number,
): RestingResult {
  const isResting = hasBuff(buffs, "rest");
  const isHurting = hasBuff(buffs, "poison") || hasBuff(buffs, "bleed") || hasBuff(buffs, "burn");
  const shouldAddRest = isOutOfCombat(lastCombat, now) && !isResting && !isHurting;
  return { shouldAddRest, isResting: shouldAddRest ? true : isResting };
}

/**
 * Adds the buffs' flat and percent bonuses to the totals used for item requirements. Flat bonuses
 * only apply to stats that are already non-zero, like before.
 */
export function addBuffBonuses(
  buffs: ActiveBuff[],
  baseStats: Record<string, any>,
  percentStats: Record<string, number>,
) {
  const base = { ...baseStats };
  const percent = { ...percentStats };
  for (const buff of buffs) {
    for (const [key, amount] of Object.entries(buff.stats ?? {})) {
      if (base[key]) base[key] += amount;
    }
    for (const [key, amount] of Object.entries(buff.percentStats ?? {})) {
      if (key in percent && amount) percent[key] += amount;
    }
  }
  return { baseStats: base, percentStats: percent };
}

/**
 * Buffs that need a weapon in hand (a readied backstab, a dagger or katar) whose holder no longer
 * holds one, marked expired, so the next `expireBuffs` takes them off. Unchanged when all fit.
 */
export function expireUnfitBuffs(buffs: ActiveBuff[] = [], holder: WeaponHolder): ActiveBuff[] {
  const definitions = buffList as Record<string, { weaponType?: "dagger" }>;
  const unfit = (buff: ActiveBuff) => {
    const weaponType = definitions[buff.name ?? ""]?.weaponType;
    return !!weaponType && !buff.isExpired && !hasVisibleWeaponType(holder, weaponType);
  };
  if (!buffs.some(unfit)) return buffs;
  return buffs.map((buff) => (unfit(buff) ? { ...buff, isExpired: true } : buff));
}
