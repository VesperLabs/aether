export {
  canCastSpell,
  checkCastReady,
  SHARED_SPELL_COOLDOWN,
  getAbilityDetails,
  getCastReadiness,
  getCastReadyAt,
  getCastTime,
  getSpellCooldown,
  isChargedAbility,
  isChannelledAbility,
} from "./cast";
export type { AbilityDetails, AbilitySlot, LastCast } from "./cast";
export { getFuseMs, getSpawnPoint } from "./fuse";
export { getStrikableBody, getStrikeRange, getStrikeVelocity } from "./strike";
export { rollSpellBuff, rollSpellCrit, rollSpellDamage } from "./damage";
export {
  getMeleeSwing,
  getSpell,
  getSpellFlight,
  getSpellArea,
  getSpellShape,
  growsWithRank,
  getSpellVelocity,
  isAimed,
  isSpellExpired,
  ridesCaster,
  breaksCover,
  strikesWithWeapon,
  swingsBlade,
  usesLeftHand,
  usesRightHand,
} from "./shape";
export { canHitNpc, canHitPlayer, isBehindCaster, isSpellVictimCandidate } from "./targeting";
export { findSpellHits, toSpellVictims } from "./hits";
export {
  SWING_DEGREES,
  SWING_TRAIL_FRACTION,
  getSwingActiveMs,
  getSwingVisibleMs,
  getSwingShape,
  isSwingClockwise,
  planSwing,
} from "./swing";
export type { SwingPlan } from "./swing";
export { characterHitBox, getAimAngle } from "./overlap";
export { piercesThrough, takeHits } from "./pierce";
export type { CharacterShapeInput } from "./overlap";
