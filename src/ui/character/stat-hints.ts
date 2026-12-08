import { LEVELS_PER_POWER, MAGIC_FIND_HALF_POINT, REST_TICK_MS } from "@/content";
import {
  ATTACK_SPEED_PER_DEXTERITY,
  CAST_SPEED_PER_INTELLIGENCE,
  convertMsToS,
  CRIT_PER_DEXTERITY,
  DEFENSE_PER_POWER,
  DODGE_PER_DEXTERITY,
  HP_PER_VITALITY,
  REGEN_HP_PER_VITALITY,
  REGEN_MP_PER_INTELLIGENCE,
  MAX_AVOIDANCE,
  MAX_RESISTANCE,
  MIN_DELAY_MS,
  MP_PER_INTELLIGENCE,
  SPELL_DAMAGE_PER_SPELL_POWER,
  SPELL_POWER_PER_INTELLIGENCE,
  WALK_SPEED_PER_DEXTERITY,
  WEAPON_DAMAGE_PER_ATTRIBUTE,
} from "@/rules/stats";

const MIN_DELAY = convertMsToS(MIN_DELAY_MS);

/** An element you can resist: the damage you add of it, and how much of it you shrug off. */
const resistable = (name: string) =>
  `${name} damage added to your hits. Resistance cuts ${name.toLowerCase()} damage you take by that percent, up to ${MAX_RESISTANCE}%.`;

/** What each row of the stats menu does, with the numbers behind it, shown on hover. */
export const STAT_HINTS = {
  strength: `Each point adds ${WEAPON_DAMAGE_PER_ATTRIBUTE}% melee weapon damage. Every 2 points add 1 defense.`,
  dexterity: `Each point adds ${WEAPON_DAMAGE_PER_ATTRIBUTE}% ranged weapon damage, ${CRIT_PER_DEXTERITY}% crit chance, ${DODGE_PER_DEXTERITY}% dodge chance, ${ATTACK_SPEED_PER_DEXTERITY}% attack speed and ${WALK_SPEED_PER_DEXTERITY} walk speed.`,
  intelligence: `Each point adds ${MP_PER_INTELLIGENCE} MP, ${SPELL_POWER_PER_INTELLIGENCE} spell power and ${CAST_SPEED_PER_INTELLIGENCE}% cast speed. Every ${REGEN_MP_PER_INTELLIGENCE} points add 1% MP regen.`,
  vitality: `Each point adds ${HP_PER_VITALITY} HP. Every ${REGEN_HP_PER_VITALITY} points add 1% HP regen.`,
  damage:
    "A full swing's damage: your weapon plus your fists, raised by strength (dexterity for ranged weapons). The target's defense cuts it.",
  spellPower: `Each point makes your spells hit ${SPELL_DAMAGE_PER_SPELL_POWER}% harder.`,
  critChance: "Chance for a weapon hit to be critical. Up to 100%.",
  critMultiplier: "A critical hit's weapon damage is multiplied by this.",
  armorPierce: "Ignores this much of the target's defense.",
  accuracy: "Takes this much off the target's dodge chance.",
  defense: `Cuts weapon damage you take, with diminishing returns. ${DEFENSE_PER_POWER} defense halves a level 1 foe's hits; every ${LEVELS_PER_POWER} levels a foe has takes ${DEFENSE_PER_POWER} more for the same cut.`,
  dodgeChance: `Chance to avoid a hit entirely, less the attacker's accuracy. Up to ${MAX_AVOIDANCE}%.`,
  blockChance: `Chance to block a hit outright. Up to ${MAX_AVOIDANCE}%.`,
  regenHp: `While resting out of combat, you heal this much of your max HP every ${convertMsToS(REST_TICK_MS)}. Food adds more.`,
  regenMp: "You get back this much of your max MP every second, in or out of combat.",
  attackDelay: `Seconds between your attacks. Lower is faster, down to ${MIN_DELAY}.`,
  chargeSpeed: "How much faster your attacks charge up: +100% charges in half the time.",
  castDelay: `Seconds between your casts. Lower is faster, down to ${MIN_DELAY}.`,
  walkSpeed: "How fast you move.",
  fire: resistable("Fire"),
  water: resistable("Water"),
  earth: resistable("Earth"),
  light: resistable("Light"),
  holy: "Holy damage added to your hits. Nothing resists holy.",
  magicFind: `Makes rare, unique and set drops likelier, with diminishing returns: ${MAGIC_FIND_HALF_POINT} doubles the odds, and nothing triples them.`,
  expGain: "Extra experience from every kill, as a percent.",
} as const;

export type StatHint = keyof typeof STAT_HINTS;
