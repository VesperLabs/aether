export const CHAR_CLASSES = ["mage", "warrior", "rogue", "cleric"] as const;
export type CharClass = (typeof CHAR_CLASSES)[number];

export type StatName =
  | "accuracy"
  | "armorPierce"
  | "attackDelay"
  | "blockChance"
  | "catchChance"
  | "chargeSpeed"
  | "chargeTime"
  | "castDelay"
  | "critChance"
  | "critMultiplier"
  | "defense"
  | "dexterity"
  | "dodgeChance"
  | "missChance"
  | "expGain"
  | "earthResistance"
  | "fireDamagePercent"
  | "fireResistance"
  | "hpSteal"
  | "intelligence"
  | "lightResistance"
  | "magicFind"
  | "maxDamage"
  | "maxEarthDamage"
  | "maxFireDamage"
  | "maxHolyDamage"
  | "maxHp"
  | "maxLightDamage"
  | "maxMp"
  | "maxWaterDamage"
  | "minDamage"
  | "minEarthDamage"
  | "minFireDamage"
  | "minHolyDamage"
  | "minLightDamage"
  | "minWaterDamage"
  | "mpSteal"
  | "backstabBonus"
  | "blockHealBonus"
  | "poisonDamage"
  | "bleedDamage"
  | "burnDamage"
  | "range"
  | "healHp"
  | "healPercent"
  | "regenHp"
  | "regenMp"
  | "spellPower"
  | "strength"
  | "vitality"
  | "walkSpeed"
  | "waterDamagePercent"
  | "waterResistance";

export type PercentStatName =
  | "attackDelay"
  | "castDelay"
  | "damage"
  | "defense"
  | "dexterity"
  | "fireDamage"
  | "waterDamage"
  | "intelligence"
  | "maxHp"
  | "maxMp"
  | "spellPower"
  | "strength"
  | "vitality"
  | "walkSpeed";

export type EffectName =
  | "hp"
  | "mp"
  | "minDamage"
  | "maxDamage"
  | "fireConversion"
  | "minEarthDamage"
  | "maxEarthDamage"
  | "minFireDamage"
  | "maxFireDamage"
  | "minHolyDamage"
  | "maxHolyDamage"
  | "minLightDamage"
  | "maxLightDamage"
  | "minWaterDamage"
  | "maxWaterDamage";

/** A fixed value, or a `[min, max]` range that is rolled when the item is built. */
type StatRange = readonly [number, number];
type StatValue = number | StatRange;

export type StatBlock = { readonly [K in StatName]?: StatValue };
export type PercentStatBlock = { readonly [K in PercentStatName]?: StatValue };
export type EffectBlock = { readonly [K in EffectName]?: StatValue };

/**
 * What casting a spell takes: its costs and how long it takes (to fully charge, for one that does
 * damage). Never a stat: a spell's `stats`, like gear's, would be bonuses to whoever holds it.
 */
export interface CastBlock {
  readonly mpCost?: number;
  readonly hpCost?: number;
  readonly castTime?: number;
}
