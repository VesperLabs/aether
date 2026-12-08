/** How much each attribute point is worth. Tune these to rebalance every class at once. */

/** HP each point of vitality adds, on top of the starting `maxHp`. */
export const HP_PER_VITALITY = 7;
/** Every rest tick heals `regenHp` percent of max HP; everyone starts with this much. Food adds more. */
export const BASE_REGEN_HP = 3;
/** Every second, `regenMp` percent of max MP comes back; everyone starts with this much. */
export const BASE_REGEN_MP = 1;
/** Intelligence points for each extra 1% of `regenMp`. */
export const REGEN_MP_PER_INTELLIGENCE = 20;
/** Vitality points for each extra 1% of `regenHp`. */
export const REGEN_HP_PER_VITALITY = 20;
/** Percent more weapon damage per point of the weapon's attribute: strength, or dexterity for ranged. */
export const WEAPON_DAMAGE_PER_ATTRIBUTE = 1;
/** Walk speed each point of dexterity adds. */
export const WALK_SPEED_PER_DEXTERITY = 0.03;
/** The shortest attack or cast delay (ms), however fast a character gets. */
export const MIN_DELAY_MS = 200;
/** MP each point of intelligence adds, on top of the starting `maxMp`. */
export const MP_PER_INTELLIGENCE = 3;
/** Spell power each point of intelligence adds. */
export const SPELL_POWER_PER_INTELLIGENCE = 0.5;
/**
 * Percent more spell damage per point of spell power: it multiplies a spell's whole range, as
 * strength does a weapon's, so a charged cast still spans its spell's min to max.
 */
export const SPELL_DAMAGE_PER_SPELL_POWER = 1;
/** Crit and dodge chance (percent) each point of dexterity adds. */
export const CRIT_PER_DEXTERITY = 0.2;
export const DODGE_PER_DEXTERITY = 0.15;
/** Percent faster swings per dexterity, and faster casts per intelligence: 20 points is 10%. */
export const ATTACK_SPEED_PER_DEXTERITY = 0.5;
export const CAST_SPEED_PER_INTELLIGENCE = 0.5;
/** Highest dodge or block chance (percent): stacking both still leaves most hits landing. */
export const MAX_AVOIDANCE = 60;
/** Highest elemental resistance (percent): past 100 an element would heal, so it stops short. */
export const MAX_RESISTANCE = 75;
export const RESISTANCES = [
  "fireResistance",
  "lightResistance",
  "waterResistance",
  "earthResistance",
] as const;
