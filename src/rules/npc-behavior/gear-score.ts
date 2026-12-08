/*
 * How good a piece of gear is to an NPC sizing it up, as a player reads its tooltip: what its
 * stats (the family's at its tier, plus every socketed card) and triggers give, plus its open mod
 * slots, since an NPC sockets the cards it finds. Never what it sells for.
 */

/** A piece of gear, as far as scoring goes. */
export interface ScoredGear {
  stats?: Readonly<Record<string, number>>;
  percentStats?: Readonly<Record<string, number>>;
  triggers?: readonly { level?: number }[];
  mods?: readonly (string | null)[];
  tier?: number;
}

/** What a point of each stat is worth, in points of defense. Unlisted stats count for nothing. */
const STAT_WEIGHTS: Readonly<Record<string, number>> = {
  defense: 1,
  strength: 1.5,
  dexterity: 1.5,
  intelligence: 1.5,
  vitality: 1.5,
  maxHp: 0.2,
  maxMp: 0.5,
  spellPower: 1,
  blockChance: 1,
  critChance: 1,
  dodgeChance: 1,
  accuracy: 0.5,
  armorPierce: 0.5,
  /* A percent of max hp every rest tick: each point is worth more than a flat stat */
  regenHp: 2,
  regenMp: 1,
  hpSteal: 1,
  mpSteal: 1,
  fireResistance: 0.3,
  waterResistance: 0.3,
  earthResistance: 0.3,
  lightResistance: 0.3,
  holyResistance: 0.3,
  /* Reach: a bow pays for it in damage, and hitting from afar is worth that */
  range: 0.5,
  magicFind: 0.2,
  expGain: 0.2,
};

/** Casters fight with spells: spell power and their mind count far more than a weapon's damage. */
const CASTERS = ["mage", "cleric"];
const CASTER_WEIGHTS: Readonly<Record<string, number>> = {
  spellPower: 3,
  intelligence: 2.5,
  maxMp: 1,
  regenMp: 2,
  mpSteal: 2,
};
/** Each class values its lead attribute more (see `classAttributes`). */
const LEAD_WEIGHTS: Readonly<Record<string, Readonly<Record<string, number>>>> = {
  warrior: { strength: 2.5 },
  rogue: { dexterity: 2.5 },
  mage: CASTER_WEIGHTS,
  cleric: { ...CASTER_WEIGHTS, vitality: 2 },
};

/**
 * Damage stats count per second of fully charged hits (the charge, or the swing if longer), so a
 * quick dagger and a slow axe compare fairly.
 */
const DAMAGE_WEIGHT = 2;
const CASTER_DAMAGE_WEIGHT = 0.5;
const PERCENT_WEIGHT = 0.5;
const TRIGGER_WEIGHT = 5;
/** An open slot is worth about a card in it (a `sturdy` card adds 2 defense a tier). */
const OPEN_SLOT_WEIGHT = 2;

const isDamage = (stat: string) => /^(min|max)\w*Damage$/.test(stat);

/** How good `item` is to a character of `charClass`. */
export function gearScore(item: ScoredGear, charClass?: string): number {
  const stats = item.stats ?? {};
  const weights = { ...STAT_WEIGHTS, ...LEAD_WEIGHTS[charClass ?? ""] };
  const damageWeight = CASTERS.includes(charClass ?? "") ? CASTER_DAMAGE_WEIGHT : DAMAGE_WEIGHT;
  const cycle = Math.max(stats.chargeTime ?? 0, stats.attackDelay ?? 0) || 1000;
  const swingsPerSecond = 1000 / cycle;
  let score = 0;
  for (const [stat, value] of Object.entries(stats)) {
    if (isDamage(stat)) score += (value / 2) * damageWeight * swingsPerSecond;
    else score += value * (weights[stat] ?? 0);
  }
  for (const value of Object.values(item.percentStats ?? {})) score += value * PERCENT_WEIGHT;
  for (const trigger of item.triggers ?? []) score += (trigger.level ?? 1) * TRIGGER_WEIGHT;
  const open = (item.mods ?? []).filter((mod) => !mod).length;
  return score + open * OPEN_SLOT_WEIGHT * Math.max(item.tier ?? 1, 1);
}
