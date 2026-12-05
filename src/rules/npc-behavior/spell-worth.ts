import { defenseReduction, SPELL_DAMAGE_PER_SPELL_POWER } from "@/rules/stats";
import { SPELL_MP_RESERVE } from "./constants";

type Numbers = Record<string, unknown>;

/** What an NPC weighs its attack spells against: its swing on this foe, and the mp it keeps back. */
export interface SpellBudget {
  /** The caster's stats. */
  caster: Numbers;
  /** Its foe's stats (defense, resistances), when it has one. */
  victim: Numbers;
  /** Average damage one plain attack does to that foe. */
  attackDamage: number;
  /** Mp it won't spend below on attack spells; it swings while that refills. */
  mpReserve: number;
}

const num = (value: unknown) => Number(value) || 0;
const RESISTED = ["Fire", "Light", "Water", "Earth"];

/**
 * Average elemental damage of the ranges in `bag` after the victim's resistances, as
 * `calculateElementalDamage` deals it: each element at least 1 unless wholly resisted, holy unresisted.
 */
function elementalOn(bag: Numbers, victim: Numbers) {
  const avg = (el: string) => (num(bag[`min${el}Damage`]) + num(bag[`max${el}Damage`])) / 2;
  let total = num(bag.maxHolyDamage) > 0 ? Math.max(1, avg("Holy")) : 0;
  for (const el of RESISTED) {
    const resist = num(victim[`${el.toLowerCase()}Resistance`]) / 100;
    if (num(bag[`max${el}Damage`]) > 0 && resist < 1) total += Math.max(1, avg(el) * (1 - resist));
  }
  return total;
}

/**
 * Its plain attack's average damage on the victim, as `rollAttack` deals it: the weapon's range cut
 * by the victim's defense (at least 1), plus the elements it carries.
 */
function attackOn(caster: Numbers, victim: Numbers) {
  const weapon = (num(caster.minDamage) + num(caster.maxDamage)) / 2;
  const defense = Math.max(0, num(victim.defense) - num(caster.armorPierce));
  const physical = Math.max(1, weapon * (1 - defenseReduction(defense, num(caster.level) || 1)));
  return physical + elementalOn(caster, victim);
}

/**
 * A spell's average damage on the budget's victim, as `rollSpellDamage` deals it: its effects plus
 * the caster's matching stats, times its spell power, less the victim's resistances. Defense doesn't
 * touch it.
 */
export function spellDamageOn(effects: Numbers | null | undefined, budget: SpellBudget) {
  if (!effects) return 0;
  const { caster, victim } = budget;
  const scale = 1 + (Math.max(0, num(caster.spellPower)) * SPELL_DAMAGE_PER_SPELL_POWER) / 100;
  const scaled: Numbers = {};
  for (const key of Object.keys(effects))
    scaled[key] = (num(effects[key]) + num(caster[key])) * scale;
  return elementalOn(scaled, victim);
}

/** How a hunter (an adventurer) weighs its attack spells against `victim`, as a player would. */
export function getSpellBudget(
  caster: object | null | undefined,
  victim: object | null | undefined,
): SpellBudget | undefined {
  if (!caster) return undefined;
  const c = caster as Numbers;
  const v = (victim ?? {}) as Numbers;
  return {
    caster: c,
    victim: v,
    attackDamage: attackOn(c, v),
    mpReserve: num(c.maxMp) * SPELL_MP_RESERVE,
  };
}
