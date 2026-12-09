import type { BuffDefinition } from "./buff-types";

/**
 * Every buff and debuff at level 1, and what each level past it adds (`perLevel`). Most grow
 * by their own base each level. Crowd control grows longer instead of stronger, and haste in
 * small steps, so neither hits a stat's cap.
 */
export const buffList = {
  evasion: {
    type: "buff",
    duration: 10000,
    stats: { dodgeChance: 15 },
    perLevel: { stats: { dodgeChance: 10 } },
  },
  /** A halo of dawn light: swings burn with holy damage for a moment. */
  aureole: {
    type: "buff",
    icon: "holy",
    duration: 6000,
    stats: { minHolyDamage: 2, maxHolyDamage: 4 },
    perLevel: { stats: { minHolyDamage: 2, maxHolyDamage: 4 } },
  },
  haste: {
    type: "buff",
    duration: 10000,
    stats: { walkSpeed: 20 },
    percentStats: { attackDelay: -15, castDelay: -15 },
    perLevel: { stats: { walkSpeed: 5 }, percentStats: { attackDelay: -3, castDelay: -3 } },
  },
  /** More of your weapon damage, by percent, so it keeps up with your gear. */
  brute: {
    type: "buff",
    duration: 10000,
    percentStats: { damage: 15 },
    perLevel: { percentStats: { damage: 10 } },
  },
  /** More of your defense, by percent, so it keeps up with your gear. */
  guard: {
    type: "guard",
    duration: 10000,
    percentStats: { defense: 20 },
    perLevel: { percentStats: { defense: 10 } },
  },
  adrenaline: {
    type: "buff",
    duration: 5000,
    stats: { chargeSpeed: 30 },
    perLevel: { stats: { chargeSpeed: 20 } },
  },
  siphon: {
    type: "buff",
    duration: 5000,
    stats: { mpSteal: 15 },
    perLevel: { stats: { mpSteal: 10 } },
  },
  vampire: {
    type: "buff",
    duration: 5000,
    stats: { hpSteal: 15 },
    perLevel: { stats: { hpSteal: 10 } },
  },
  endurance: {
    type: "buff",
    duration: 10000,
    percentStats: { maxHp: 10 },
    perLevel: { percentStats: { maxHp: 10 } },
  },
  genius: {
    type: "buff",
    duration: 10000,
    percentStats: { maxMp: 10 },
    perLevel: { percentStats: { maxMp: 10 } },
  },
  /** Food for resting: each rest tick heals this much more of max hp (HP regen). */
  protein: {
    type: "buff",
    duration: 30000,
    dispelInCombat: true,
    stats: { regenHp: 3 },
    perLevel: { stats: { regenHp: 3 } },
    description: "Out of combat: you heal more each time you rest.",
  },
  /** A clear head: mana flows back faster, even mid-fight. */
  clarity: {
    type: "buff",
    duration: 10000,
    stats: { regenMp: 4 },
    perLevel: { stats: { regenMp: 4 } },
  },
  vitamins: {
    type: "buff",
    duration: 30000,
    dispelInCombat: true,
    stats: { regenMp: 1 },
    perLevel: { stats: { regenMp: 1 } },
    description: "Out of combat: your mana comes back faster.",
  },
  stimulant: {
    type: "buff",
    duration: 15000,
    dispelInCombat: true,
    stats: { chargeSpeed: 10 },
    perLevel: { stats: { chargeSpeed: 10 } },
  },
  /**
   * Healing over time that works mid-fight: every `HEAL_TICK_MS`, `healPercent` of max hp plus the
   * caster's spell power as flat `healHp`. Separate from resting.
   */
  regeneration: {
    type: "buff",
    duration: 20000,
    stats: { healPercent: 1.5 },
    perLevel: { stats: { healPercent: 0.5 } },
    description: "Heals you every few seconds, even in combat.",
  },
  /** Bandaging up: heals each tick while the bandage spell is cast (its `channel`). */
  bandaged: {
    type: "buff",
    icon: "bandage",
    duration: 5000,
    stats: { healPercent: 8 },
    perLevel: { stats: { healPercent: 2 } },
    description: "Bandaging your wounds: you heal every second while you keep at it.",
  },
  rest: {
    type: "buff",
    duration: -1,
    dispelInCombat: true,
    description: "Healing while you are out of combat. Food makes it heal more.",
  },
  /**
   * A raised shield: the next enemy hit in this window is caught and heals instead (see
   * `rules/combat/shield-block.ts`). The first hit spends it.
   */
  shieldBlock: {
    type: "buff",
    icon: "shield-block",
    duration: 1000,
    /* Heals the caught hit plus this percent of it on top */
    stats: { blockHealBonus: 100 },
    perLevel: { stats: { blockHealBonus: 25 } },
    description: "Your raised shield turns the next hit into healing, and more on top.",
  },
  /** Smoke in the eyes: weapon hits often miss. Spells still land. */
  blind: {
    type: "debuff",
    duration: 15000,
    stats: { missChance: 30 },
    perLevel: { stats: { missChance: 10 } },
    description: "Can't see: your attacks often miss.",
  },
  stun: { type: "debuff", duration: 500, knockback: true, perLevel: { duration: 100 } },
  /**
   * Struggling in a thrown ball. When it runs out the thrower may catch it (`rules/capture`): the
   * better the ball, the higher the level, the likelier the catch.
   */
  capturing: {
    type: "debuff",
    duration: 1800,
    onExpire: "catch",
    description: "Struggling inside a ball.",
  },
  slow: {
    type: "debuff",
    duration: 3000,
    stats: { walkSpeed: -25 },
    percentStats: { attackDelay: 20, castDelay: 20 },
    perLevel: { duration: 500 },
  },
  poison: {
    type: "debuff",
    duration: 10000,
    stats: { poisonDamage: 1 },
    perLevel: { stats: { poisonDamage: 1 } },
  },
  /** Open wounds: hp drips away, a little faster and shorter than poison. */
  bleed: {
    type: "debuff",
    duration: 4000,
    stats: { bleedDamage: 1 },
    perLevel: { stats: { bleedDamage: 1 } },
    description: "Losing HP from open wounds.",
  },
  /** On fire: hp burns away in fire damage, harder than poison but over quickly. */
  burn: {
    type: "debuff",
    duration: 3000,
    stats: { burnDamage: 2 },
    perLevel: { stats: { burnDamage: 1 } },
    description: "Losing HP to flames.",
  },
  fortune: {
    type: "buff",
    duration: 10000,
    stats: { magicFind: 25 },
    perLevel: { stats: { magicFind: 10 } },
    description: "Increased chance to find loot from slain enemies.",
  },
  /**
   * Ready to strike: the next weapon hit, from behind, hits `backstabBonus` percent harder. Lasts until a
   * hit spends it, as stealth does: one from the front spends it for nothing.
   */
  backstab: {
    type: "buff",
    duration: -1,
    dispelOnWeaponHit: true,
    weaponType: "dagger",
    /* A multiplier on the whole hit, so it keeps up with gear; stacked on stealth's sure crit */
    stats: { backstabBonus: 50 },
    perLevel: { stats: { backstabBonus: 25 } },
    description: "Your next weapon hit from behind deals far more damage.",
  },
  stealth: {
    type: "buff",
    duration: -1,
    dispelAfterAttack: true,
    dispelInCombat: true,
    dispelOnHit: true,
    stats: { critChance: 100 },
    percentStats: { walkSpeed: -50 },
    description: "Hidden from sight while you are out of combat.",
  },
} as const satisfies Readonly<Record<string, BuffDefinition>>;

export type BuffName = keyof typeof buffList;
