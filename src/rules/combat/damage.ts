import { defenseReduction, mergeAndAddValues, type StatBag } from "@/rules/stats";
import { randomInt, type Rng } from "@/rules/loot";

/**
 * Elemental damage ranges, e.g. `minFireDamage` / `maxFireDamage`, and the attacker's
 * `fireDamagePercent` / `waterDamagePercent` (more of that damage from gear). Missing ones count as 0.
 */
export type ElementalDamages = Record<string, number | undefined>;

export interface ElementalResult {
  /** Fire, light, water and earth damage after the victim's resistances. */
  eleDamage: number;
  /** Holy damage ignores resistances. */
  holyDamage: number;
  /** The elements that did damage, strongest first. */
  elements: string[];
}

/**
 * Each element's damage from its range, then the victim's resistances (a percentage). With
 * `charge` (a charged swing, 0 to 1) it slides from min to max as weapon damage does; without
 * (spells, NPCs) it's rolled.
 */
export function calculateElementalDamage(
  eleDamages: ElementalDamages,
  victimStats: StatBag,
  rng: Rng,
  charge?: number,
): ElementalResult {
  const inRange = (min: number, max: number) =>
    charge === undefined
      ? randomInt(rng, min, max)
      : Math.round(min + (Math.max(min, max) - min) * Math.min(1, Math.max(0, charge)));
  const {
    minFireDamage = 0,
    maxFireDamage = 0,
    minLightDamage = 0,
    maxLightDamage = 0,
    minWaterDamage = 0,
    maxWaterDamage = 0,
    minEarthDamage = 0,
    maxEarthDamage = 0,
    minHolyDamage = 0,
    maxHolyDamage = 0,
    fireDamagePercent = 0,
    waterDamagePercent = 0,
  } = eleDamages;

  const fireDamageRoll = inRange(minFireDamage, maxFireDamage) * (1 + fireDamagePercent / 100);
  const lightDamageRoll = inRange(minLightDamage, maxLightDamage);
  const waterDamageRoll = inRange(minWaterDamage, maxWaterDamage) * (1 + waterDamagePercent / 100);
  const earthDamageRoll = inRange(minEarthDamage, maxEarthDamage);
  const holyDamageRoll = inRange(minHolyDamage, maxHolyDamage);

  const fireResistance = (victimStats.fireResistance || 0) / 100;
  const lightResistance = (victimStats.lightResistance || 0) / 100;
  const waterResistance = (victimStats.waterResistance || 0) / 100;
  const earthResistance = (victimStats.earthResistance || 0) / 100;

  /* An element you have always does at least 1 (a tier-1 mod rolls 0 to 1), unless wholly resisted */
  const afterResistance = (roll: number, max: number, resistance: number) =>
    max > 0 && resistance < 1 ? Math.max(1, Math.floor(roll * (1 - resistance))) : 0;
  const fireDamageAfterReduction = afterResistance(fireDamageRoll, maxFireDamage, fireResistance);
  const lightDamageAfterReduction = afterResistance(
    lightDamageRoll,
    maxLightDamage,
    lightResistance,
  );
  const waterDamageAfterReduction = afterResistance(
    waterDamageRoll,
    maxWaterDamage,
    waterResistance,
  );
  const earthDamageAfterReduction = afterResistance(
    earthDamageRoll,
    maxEarthDamage,
    earthResistance,
  );

  const holyDamage = maxHolyDamage > 0 ? Math.max(1, Math.floor(holyDamageRoll)) : 0;

  const eleDamage = Math.floor(
    fireDamageAfterReduction +
      lightDamageAfterReduction +
      waterDamageAfterReduction +
      earthDamageAfterReduction,
  );

  const elements: { type: string; damage: number }[] = [];
  if (fireDamageAfterReduction > 0)
    elements.push({ type: "fire", damage: fireDamageAfterReduction });
  if (lightDamageAfterReduction > 0) {
    elements.push({ type: "light", damage: lightDamageAfterReduction });
  }
  if (waterDamageAfterReduction > 0) {
    elements.push({ type: "water", damage: waterDamageAfterReduction });
  }
  if (earthDamageAfterReduction > 0) {
    elements.push({ type: "earth", damage: earthDamageAfterReduction });
  }
  elements.sort((a, b) => b.damage - a.damage);

  return { eleDamage, holyDamage, elements: elements.map((d) => d.type) };
}

/**
 * Weapon damage between min and max. With `charge` (a player's swing, 0 to 1: see `getCharge`)
 * it slides from min on a tap to max on a full charge. Without it (NPCs) it's rolled.
 */
export function calculateWeaponDamage(attacker: StatBag, rng: Rng, charge?: number): number {
  const min = attacker.minDamage || 0;
  const max = Math.max(min, attacker.maxDamage || 0);
  if (charge === undefined) return randomInt(rng, min, max);
  const ratio = Math.min(1, Math.max(0, charge));
  return Math.round(min + (max - min) * ratio);
}

export type AttackRoll =
  | { outcome: "miss" }
  | { outcome: "block" }
  | {
      outcome: "hit";
      isCritical: boolean;
      /** Whole points of weapon damage, after defense and crits. */
      physicalDamage: number;
      /** Elemental damage after resistances, plus holy damage. */
      eleDamage: number;
      /** "physical" first (if any), then the elements that hit, strongest first. */
      elements: string[];
      totalDamage: number;
    };

/** How much harder a readied backstab (`backstabBonus`) hits: only from behind, else not at all. */
function backstabMultiplier(attacker: StatBag, fromBehind: boolean) {
  return fromBehind ? 1 + Math.max(0, Number(attacker.backstabBonus || 0)) / 100 : 1;
}

/**
 * Swing damage turned to fire (flame slash): raised by the attacker's fire damage bonus and cut by
 * the victim's fire resistance instead of its defense. At least 1 unless wholly resisted.
 */
function convertToFire(damage: number, attacker: StatBag, victim: StatBag) {
  const resistance = (victim.fireResistance || 0) / 100;
  if (resistance >= 1) return 0;
  const boosted = damage * (1 + (attacker.fireDamagePercent || 0) / 100);
  return Math.max(1, Math.floor(boosted * (1 - resistance)));
}

/**
 * Resolves one weapon attack: dodge, block, crit, then damage. Rolls dodge, block and crit
 * in that order whatever happens, then the elemental rolls only if the attack lands.
 * `effects` are extra stats from an attack-spell (like flame-slash) added to the attacker's.
 * `charge` sets a player's weapon damage (see `calculateWeaponDamage`). Struck from behind
 * (`fromBehind`), a readied backstab (the attacker's `backstabBonus`) adds that much more, crit or
 * not.
 */
export function rollAttack(
  attacker: StatBag,
  victim: StatBag,
  effects: StatBag | undefined,
  rng: Rng,
  charge?: number,
  fromBehind = false,
): AttackRoll {
  const mergedStats = mergeAndAddValues(attacker, effects);

  const dodgeRoll = randomInt(rng, 1, 100);
  const blockRoll = randomInt(rng, 1, 100);
  const critRoll = randomInt(rng, 1, 100);

  const damage = calculateWeaponDamage(attacker, rng, charge);

  /* Armor pierce ignores that much of the victim's defense; what is left has diminishing returns */
  const effectiveDefense = Math.max(0, (victim.defense || 0) - (attacker.armorPierce || 0));
  const reduction = 1 - defenseReduction(effectiveDefense, attacker.level || 1);
  /* Blinded attackers (`missChance`) miss more, on top of the victim's dodge */
  const dodgeChance =
    Math.max(0, victim.dodgeChance - attacker.accuracy) + Math.max(0, attacker.missChance || 0);

  /* Flame slash turns this share of the swing to fire, past its defense; over 1 it hits harder */
  const converted = Math.max(0, Number(effects?.fireConversion || 0)) / 100;
  let isCritical = false;
  let physicalDamage = converted >= 1 ? 0 : Math.max(1, damage * (1 - converted) * reduction);
  let fireDamage = converted > 0 ? convertToFire(damage * converted, attacker, victim) : 0;
  if (dodgeRoll < dodgeChance) return { outcome: "miss" };
  if (blockRoll < victim.blockChance) return { outcome: "block" };
  if (attacker.critChance && critRoll <= attacker.critChance) {
    isCritical = true;
    const multiplier = attacker.critMultiplier || 1;
    if (physicalDamage > 0) physicalDamage = Math.max(1, physicalDamage * multiplier);
    fireDamage = Math.floor(fireDamage * multiplier);
  }
  const backstab = backstabMultiplier(attacker, fromBehind);
  physicalDamage *= backstab;
  fireDamage = Math.floor(fireDamage * backstab);

  /* Holy ignores resistances */
  const elemental = calculateElementalDamage(mergedStats, victim, rng, charge);
  const { elements } = elemental;
  const eleDamage = elemental.eleDamage + elemental.holyDamage + fireDamage;
  if (elemental.holyDamage > 0) elements.push("holy");
  if (fireDamage > 0 && !elements.includes("fire")) elements.unshift("fire");

  physicalDamage = Math.floor(physicalDamage);
  if (physicalDamage > 0) elements.unshift("physical");

  return {
    outcome: "hit",
    isCritical,
    physicalDamage,
    eleDamage,
    elements,
    totalDamage: physicalDamage + eleDamage,
  };
}
