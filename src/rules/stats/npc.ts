import { monsterHealth, naturalWeaponDamage } from "./power";
import { HP_PER_VITALITY } from "./scaling";
import { calculateStats, getBaseStats, mergeAndAddValues, type StatBag } from "./rules";

/**
 * How much harder a monster's natural weapon hits than a fist of its level. A mob at your level
 * should take about a dozen of its hits to kill you, so ones a few levels up are a real danger.
 */
const NATURAL_WEAPON_SCALE = 3;

/** What an NPC's stats are worked out from: its level, class and any base stats it overrides. */
export interface NpcStatsInput {
  baseStats?: StatBag & { level?: number };
  charClass?: string;
  /** Takes a new player's stats for its class and level, not a monster's. */
  playerLike?: boolean;
  /** A boss: `BOSS_HP_MULTIPLIER` times a monster's hp. */
  boss?: boolean;
}

/** How many times a plain monster's hp a boss of its level has. */
const BOSS_HP_MULTIPLIER = 5;

/**
 * An NPC's base stats: the class's stats for its level, tuned for monsters (no starting HP or MP,
 * a little more damage, slower walking, and attributes that grow faster with level), plus the
 * NPC's own overrides added on top.
 */
export function npcBaseStats({
  baseStats = {},
  charClass,
  playerLike,
  boss,
}: NpcStatsInput): StatBag {
  const level = baseStats.level ?? 1;
  const classStats = getBaseStats({ level, charClass });
  if (playerLike) {
    const { level: _level, ...stats } = classStats;
    return mergeAndAddValues(stats, baseStats);
  }
  // remove level so it does not get added twice
  const { level: _level, ...tuned } = {
    ...classStats,
    // vitality still adds HP, so this lands the total on the monster curve
    maxHp:
      monsterHealth(level) * (boss ? BOSS_HP_MULTIPLIER : 1) -
      classStats.vitality * HP_PER_VITALITY,
    maxMp: 0,
    // claws and teeth: a natural weapon, harder than a fist, added on top of them
    minDamage:
      classStats.minDamage + Math.round(naturalWeaponDamage(level)[0] * NATURAL_WEAPON_SCALE),
    maxDamage:
      classStats.maxDamage + Math.round(naturalWeaponDamage(level)[1] * NATURAL_WEAPON_SCALE),
    walkSpeed: classStats.walkSpeed - 30,
    intelligence: classStats.intelligence + level,
    strength: classStats.strength + level,
    dexterity: classStats.dexterity + level,
  };
  return mergeAndAddValues(tuned, baseStats);
}

/** An NPC's full stats as it spawns, before any gear or buffs. */
export function npcStats(npc: NpcStatsInput): StatBag {
  return calculateStats({ baseStats: npcBaseStats(npc), stats: {} }, true).stats;
}
