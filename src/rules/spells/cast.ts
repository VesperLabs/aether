import { findSpell, type SpellDefinition } from "@/content";
import type { StatBag } from "@/rules/stats";
import { canAffordCosts, getAbilityCosts, getChargeTime } from "@/rules/combat";
import { getSpell, strikesWithWeapon } from "./shape";

/** When each spell was last cast, plus `global` for the shared cast delay. */
export type LastCast = Record<string, number>;

export interface CastReadyInput {
  spellName?: string;
  lastCast: LastCast;
  castDelay?: number;
  now: number;
  /** Also waits out `SHARED_SPELL_COOLDOWN` since any spell (default). A thrown item doesn't. */
  shared?: boolean;
}

/**
 * After any spell, every spell waits this long, ms: spells chain one after another, never
 * several at once. Each still has its own cooldown on top.
 */
export const SHARED_SPELL_COOLDOWN = 500;

/** A spell's own cooldown in ms, on top of the shared cast delay. */
export function getSpellCooldown(spellName: string | undefined) {
  return findSpell(spellName)?.cooldown ?? 0;
}

/**
 * True if a spell can go now: its own cooldown (the cast delay plus its own) has passed, and so has
 * the shared one since any spell. A cast with no spell (an attack) waits the cast delay on `global`.
 */
export function checkCastReady(input: CastReadyInput): boolean {
  return getCastReadiness(input) >= 1;
}

/** How far through its cooldowns a spell is, 0 to 1: the slower of its own and the shared one. */
export function getCastReadiness({
  spellName,
  lastCast,
  castDelay,
  now,
  shared = true,
}: CastReadyInput): number {
  const delay = castDelay ?? 0;
  const progress = (elapsed: number, total: number) =>
    total > 0 ? Math.min(1, Math.max(0, elapsed / total)) : 1;
  const sinceAny = now - (lastCast?.global ?? 0);
  if (!spellName) return progress(sinceAny, delay);
  if (findSpell(spellName)?.standalone) {
    return progress(now - (lastCast?.[spellName] ?? 0), getSpellCooldown(spellName));
  }
  const own = progress(now - (lastCast?.[spellName] ?? 0), delay + getSpellCooldown(spellName));
  return shared ? Math.min(own, progress(sinceAny, SHARED_SPELL_COOLDOWN)) : own;
}

/**
 * When the spell will be ready to go again (see `getCastReadiness`): `now` or earlier when it is.
 * A held swing carrying it (flame slash) only starts charging then, as a bow waits on its draw.
 */
export function getCastReadyAt({ spellName, lastCast, castDelay }: Omit<CastReadyInput, "now">) {
  const delay = castDelay ?? 0;
  if (!spellName) return (lastCast?.global ?? 0) + delay;
  if (findSpell(spellName)?.standalone) {
    return (lastCast?.[spellName] ?? 0) + getSpellCooldown(spellName);
  }
  const own = (lastCast?.[spellName] ?? 0) + delay + getSpellCooldown(spellName);
  return Math.max(own, (lastCast?.global ?? 0) + SHARED_SPELL_COOLDOWN);
}

/**
 * A key of a character's abilities record. Numbers and numeric strings name the same slot
 * (`abilities[1]` is `abilities["1"]`); clients send either.
 */
export type AbilitySlot = number | string;

/**
 * Whether an ability charges: held to fill, let go to fire, its damage and procs growing with
 * the hold (see `getCastCharge`). Only spells that do damage do; buffs and dashes go off on their
 * own short `castTime`.
 */
export function isChargedAbility(ability: Record<string, any> | undefined) {
  return !!ability?.cast?.castTime && Object.keys(ability?.effects ?? {}).length > 0;
}

/**
 * Whether an ability is channelled: it works while cast (a bandage heals all along), so letting go
 * ends it early, as letting go fires a charged one.
 */
export function isChannelledAbility(ability: { spell?: { channel?: string } } | undefined) {
  return !!ability?.spell?.channel;
}

/**
 * Ms a timed ability takes: to fully charge, for a charged one. A spell that strikes with the weapon
 * (flame slash) is a swing, so it charges at the weapon's pace (`getChargeTime`), `chargeSpeed` and
 * all; any other uses its own `castTime`.
 */
export function getCastTime(
  ability: Record<string, any> | undefined,
  swingStats: { chargeTime?: number; chargeSpeed?: number },
) {
  const castTime = ability?.cast?.castTime;
  if (!castTime || !isChargedAbility(ability) || !ability?.spell) return castTime;
  return strikesWithWeapon(ability.spell) ? getChargeTime(swingStats) : castTime;
}

/** The part of an ability item the cast rules read. */
interface CastAbility {
  base?: string;
  cast?: { mpCost?: number; hpCost?: number } | null;
}

export interface CanCastInput {
  abilitySlot: AbilitySlot | undefined;
  isStunned: boolean;
  isDead: boolean;
  /** "player" characters must have the slot unlocked. */
  kind?: string;
  activeItemSlots?: string[];
  abilities?: Record<string, CastAbility | null | undefined>;
  stats?: StatBag;
  lastCast: LastCast;
  now: number;
  /** Record the cast time (the normal case) or just ask. */
  shouldUpdateState: boolean;
  /**
   * A timed cast landing: its cooldowns were judged when it began, so an instant spell cast in the
   * meantime (they cut in, see `castSpell`) can't make it fizzle.
   */
  isLanding?: boolean;
}

export interface CanCastResult {
  /** `undefined` for the quiet refusals (stunned, slot not active), which callers treat as no. */
  allowed: boolean | undefined;
  /** Cast times to store in `lastCast`. Set whenever the spell was ready, even if it ends up unaffordable. */
  castTimes?: LastCast;
}

/**
 * Can this ability be used now? Attacks (no slot) always can unless stunned or dead.
 * Spells need an unlocked slot, a ready cooldown and enough mp and hp (hp must stay above 0).
 */
export function canCastSpell(input: CanCastInput): CanCastResult {
  const { abilitySlot, isStunned, isDead, kind, activeItemSlots, abilities, stats, lastCast } =
    input;
  if (isStunned) return { allowed: undefined };
  if (isDead) return { allowed: false };
  if (!abilitySlot) return { allowed: true };
  if (kind === "player") {
    if (!activeItemSlots?.includes?.(`${abilitySlot}`)) return { allowed: undefined };
  }

  const ability = abilities?.[abilitySlot];
  const spellName = ability?.base;
  if (
    !input.isLanding &&
    !checkCastReady({ spellName, lastCast, castDelay: stats?.castDelay, now: input.now })
  ) {
    return { allowed: false };
  }
  const allowed = canAffordCosts(stats, getAbilityCosts(ability));

  /* Only a cast that goes ahead starts the cooldowns; one refused for its cost must not */
  let castTimes: LastCast | undefined;
  if (input.shouldUpdateState && allowed) {
    /* A standalone spell (the dodge) goes between others: it starts only its own cooldown */
    castTimes = findSpell(spellName)?.standalone ? {} : { global: input.now };
    if (spellName) castTimes[spellName] = input.now;
  }

  return { allowed, castTimes };
}

export interface AbilityDetailsInput {
  abilities?: Record<string, Record<string, any> | null | undefined>;
  /** Without an ability slot the attack is a ranged one if a ranged weapon is held. */
  hasRangedWeapon: boolean;
}

/**
 * An ability's item data, with the spell it casts. `origin` is where its hit comes from when not
 * its caster (a bomb's blast): what it knocks back goes away from there.
 */
export type AbilityDetails = Record<string, any> & {
  spellName: string;
  spell: SpellDefinition;
  origin?: { x: number; y: number };
};

/** The item in an ability slot and the spell it casts; no slot is the plain attack. */
export function getAbilityDetails(
  { abilities, hasRangedWeapon }: AbilityDetailsInput,
  abilitySlot: AbilitySlot | undefined,
): AbilityDetails {
  const ability = abilitySlot ? abilities?.[abilitySlot] : undefined;
  const spellName: string = abilitySlot
    ? ability?.base
    : hasRangedWeapon
      ? "attack-ranged"
      : "attack-melee";
  return { ...ability, spellName, spell: getSpell(spellName) };
}
