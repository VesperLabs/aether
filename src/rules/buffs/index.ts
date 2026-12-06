export {
  buffHealPerTick,
  catchUpRegen,
  REST_HEAL_PERCENT,
  REST_TICK_MS,
  restHealPerTick,
  runRegen,
} from "./regen";
export type { RegenTimers } from "./regen";
export {
  addBuffBonuses,
  applyBuff,
  checkResting,
  createBuff,
  dispelBuffsByProperty,
  expireBuffByName,
  expireBuffs,
  expireUnfitBuffs,
  getBuff,
  hasBuff,
} from "./rules";
export type { ActiveBuff } from "./rules";
