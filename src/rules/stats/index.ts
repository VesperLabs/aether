export { addValuesToExistingKeys, calculateStats, getBaseStats, mergeAndAddValues } from "./rules";
export { calculateExpValue, calculateNextMaxExp } from "./exp";
export type { StatBag, StatsInput } from "./rules";
export { classAttributes } from "./class-attributes";
export {
  ATTACK_SPEED_PER_DEXTERITY,
  CAST_SPEED_PER_INTELLIGENCE,
  CRIT_PER_DEXTERITY,
  DODGE_PER_DEXTERITY,
  BASE_REGEN_HP,
  BASE_REGEN_MP,
  REGEN_MP_PER_INTELLIGENCE,
  HP_PER_VITALITY,
  REGEN_HP_PER_VITALITY,
  MAX_AVOIDANCE,
  MAX_RESISTANCE,
  MIN_DELAY_MS,
  MP_PER_INTELLIGENCE,
  SPELL_DAMAGE_PER_SPELL_POWER,
  SPELL_POWER_PER_INTELLIGENCE,
  WALK_SPEED_PER_DEXTERITY,
  WEAPON_DAMAGE_PER_ATTRIBUTE,
} from "./scaling";
export { npcBaseStats, npcStats } from "./npc";
export { DEFENSE_PER_POWER, defenseReduction } from "./power";
export { isSwingStat } from "./swing-stats";
export { expForMobKill, subscribeStats } from "./system";
export { withExpGain } from "./exp";
export {
  convertMsToS,
  formatStats,
  msToHours,
  requirementText,
  roundStat,
  statLabel,
} from "./format";
export type { FormattedStat } from "./format";
