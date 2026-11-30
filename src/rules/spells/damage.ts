import {
  calculateElementalDamage,
  getProcChance,
  getProcScale,
  type ElementalResult,
} from "@/rules/combat";
import { randomInt, type Rng } from "@/rules/loot";
import { addValuesToExistingKeys, SPELL_DAMAGE_PER_SPELL_POWER, type StatBag } from "@/rules/stats";

/**
 * Rolls a spell's elemental damage: its `effects` plus the caster's matching stats, the whole range
 * scaled up by the caster's spell power (`SPELL_DAMAGE_PER_SPELL_POWER`), less the victim's
 * resistances. With `charge` (a
 * charged cast, 0 to 1) it slides from min on a tap to max on a full charge, as a weapon's does;
 * without it (NPCs) it's rolled.
 */
export function rollSpellDamage(
  effects: Record<string, number>,
  casterStats: StatBag,
  victimStats: StatBag,
  rng: Rng,
  charge?: number,
): ElementalResult {
  const baseElementalDamages = addValuesToExistingKeys(effects, casterStats);

  /* A multiplier, never a flat add: a flat one squeezes min and max together, and a tap would
   * hit nearly as hard as a full charge */
  const scale =
    1 + (Math.max(0, Number(casterStats?.spellPower || 0)) * SPELL_DAMAGE_PER_SPELL_POWER) / 100;
  const dmgWithSpellPower = Object.fromEntries(
    Object.entries(baseElementalDamages).map(([key, value]) => [
      key,
      Math.floor(Number(value) * scale),
    ]),
  );

  return calculateElementalDamage(
    {
      ...dmgWithSpellPower,
      fireDamagePercent: casterStats?.fireDamagePercent,
      waterDamagePercent: casterStats?.waterDamagePercent,
    },
    victimStats,
    rng,
    charge,
  );
}

export interface SpellCrit {
  isCritical: boolean;
  eleDamage: number;
  holyDamage: number;
}

/** Rolls the caster's crit chance for a spell that does damage, scaling both damages if it crits. */
export function rollSpellCrit(
  { eleDamage, holyDamage }: Pick<ElementalResult, "eleDamage" | "holyDamage">,
  casterStats: StatBag,
  rng: Rng,
): SpellCrit {
  const critRoll = randomInt(rng, 1, 100);
  if (casterStats.critChance && critRoll <= casterStats.critChance) {
    const multiplier = casterStats?.critMultiplier || 1;
    return {
      isCritical: true,
      /* Only a damage the spell has gets scaled: a crit must not add holy to a waterball */
      eleDamage: eleDamage > 0 ? Math.floor(Math.max(1, eleDamage * multiplier)) : 0,
      holyDamage: holyDamage > 0 ? Math.floor(Math.max(1, holyDamage * multiplier)) : 0,
    };
  }
  return { isCritical: false, eleDamage, holyDamage };
}

/**
 * Whether a spell's buffs land on this hit: `chance` percent of the time, always without one. A
 * charged cast scales the chance as a charged swing scales its procs (`getProcScale`).
 */
export function rollSpellBuff(chance: number | undefined, rng: Rng, charge?: number): boolean {
  if (chance === undefined) return true;
  return randomInt(rng, 1, 100) <= getProcChance(chance, getProcScale(charge));
}
