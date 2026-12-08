import { findSpell } from "@/content";
import { hasBuff, type ActiveBuff } from "@/rules/buffs";
import { canAffordCosts, getAbilityCosts } from "@/rules/combat";
import { isRollSpell } from "@/rules/movement";
import { checkCastReady, type LastCast } from "@/rules/spells";
import { NPC_BUFF_CAST_PROBABILITY } from "./constants";
import type { Body } from "./range";
import { getSpellBand, isInBand, type ShotBand, type SpellBodies } from "./reach";
import { slowsWalking, type FollowPace } from "./slow-buffs";
import { spellDamageOn, type SpellBudget } from "./spell-worth";

export interface NpcAbility {
  base?: string;
  cast?: { castTime?: number; mpCost?: number; hpCost?: number } | null;
  /** Its damage ranges (`minFireDamage`, ...), added to the caster's. */
  effects?: Record<string, unknown> | null;
}

export interface AbilityChoiceInput {
  self: Body;
  /** The player being fought, if any (a dead one still counts). */
  target?: Body | null;
  /** It has a foe, even one too close for `target` (in sword reach): buffs go up now. */
  inFight?: boolean;
  abilities: Record<string, NpcAbility | null | undefined>;
  buffs: ActiveBuff[];
  lastCast: LastCast;
  castDelay?: number;
  now: number;
  /** Its hp and mp, when it pays for spells: it only picks what it can afford, as a player must. */
  stats?: { hp?: number; mp?: number } | null;
  /**
   * Set for hunters: an attack spell is only worth casting when it outdamages its plain attack and
   * leaves its mp above the reserve, as a player balances their mana.
   */
  budget?: SpellBudget;
  /** Casts its balls from any distance, point blank too, as a player can (hunters). */
  pointBlank?: boolean;
  /** Keeping up with its party: out of a fight it puts on no slowing buff, or sneaks with them. */
  pace?: FollowPace;
}

/**
 * Where it casts `spellName` from: its band, from right up against its foe when it casts point
 * blank. A mob holds back to the band's least range; a player, and a hunter, needn't.
 */
export function getCastingBand(
  input: Pick<AbilityChoiceInput, "pointBlank"> & SpellBodies,
  spellName: string | undefined,
): ShotBand | undefined {
  const band = getSpellBand(spellName, input);
  return band && input.pointBlank ? { ...band, min: 0 } : band;
}

/** Whether a hunter's attack spell beats its swing and leaves mp in reserve; always true otherwise. */
function isWorthCasting(input: AbilityChoiceInput, spell: NpcAbility | null | undefined) {
  const { budget, stats } = input;
  if (!budget || !stats || !getSpellBand(spell?.base) || isWeaponStrike(spell?.base)) return true;
  const damage = spellDamageOn(spell?.effects, budget);
  if (damage <= budget.attackDamage) return false;
  const mpCost = getAbilityCosts(spell).mp ?? 0;
  return !mpCost || (stats.mp ?? 0) - mpCost >= budget.mpReserve;
}

function isSpellCastable(input: AbilityChoiceInput, spell: NpcAbility | null | undefined) {
  const spellName = spell?.base;
  return (
    findSpell(spellName) &&
    canAfford(input, spell) &&
    isWorthCasting(input, spell) &&
    checkCastReady({
      spellName,
      lastCast: input.lastCast,
      castDelay: input.castDelay,
      now: input.now,
    })
  );
}

/** Whether it has the mp and hp the spell costs, by the rule players are held to. */
function canAfford(input: AbilityChoiceInput, spell: NpcAbility | null | undefined) {
  const costs = getAbilityCosts(spell);
  if (!input.stats || (!costs.mp && !costs.hp)) return true;
  return canAffordCosts(input.stats, costs);
}

/** Attack spells need the target within their range band, auras need no target (and a lucky roll). */
function isTargetSuitableForSpell(
  input: AbilityChoiceInput,
  spell: NpcAbility | null | undefined,
  rng: () => number,
) {
  const spellName = spell?.base;
  /* Strikes with the weapon are swings (`pickWeaponStrike`), never cast */
  if (isWeaponStrike(spellName)) return false;
  const band = getCastingBand(input, spellName);
  if (input.target && band) return isInBand(input.self, input.target, band);
  // Auras on itself when not already under them: as soon as a fight is on, now and then out of one
  if (isSelfBuff(spellName)) {
    if (hasBuff(input.buffs, spellName as string)) return false;
    const inFight = !!(input.target || input.inFight);
    if (!inFight && slowsWalking(spellName)) {
      if (input.pace?.isOnTheMove) return false;
      /* With a player to keep pace with, it sneaks only when they do, never on a whim */
      if (input.pace) return !!input.pace.leadSneaking;
    }
    return inFight || rng() < NPC_BUFF_CAST_PROBABILITY;
  }
  return false;
}

/**
 * Its abilities, the one it cast longest ago first, so it works through all it knows rather than
 * always reaching for the first: spells share a cooldown, so the first would be ready every time.
 */
function byLeastRecent(input: Pick<AbilityChoiceInput, "abilities" | "lastCast">) {
  const castAt = (spell: NpcAbility | null | undefined) =>
    input.lastCast?.[spell?.base ?? ""] ?? -Infinity;
  /* The dodge is never cast: it rolls out of a windup (see `planNpcRoll`) */
  return Object.entries(input.abilities)
    .filter(([, spell]) => !isRollSpell(findSpell(spell?.base)))
    .sort(([, a], [, b]) => castAt(a) - castAt(b));
}

/** An aura it puts on itself (brute, guard). */
export function isSelfBuff(spellName: string | undefined) {
  const spell = findSpell(spellName);
  return spell?.delivery.type === "aura" && spell.targets.includes("self");
}

/** A spell that strikes with the weapon, as a swing does (flame slash). */
function isWeaponStrike(spellName: string | undefined) {
  const spell = findSpell(spellName);
  return spell?.delivery.type === "swing" && spell.targets.includes("enemy");
}

/**
 * A spell to charge into the swing it's starting (flame slash), as a player does: only one ready
 * now, as a bow can't be drawn before it's ready. The one it struck with longest ago first; none it
 * can't afford.
 */
export function pickWeaponStrike(input: AbilityChoiceInput) {
  for (const [slot, spell] of byLeastRecent(input)) {
    if (!isWeaponStrike(spell?.base) || !findSpell(spell?.base) || !canAfford(input, spell))
      continue;
    const ready = checkCastReady({
      spellName: spell?.base,
      lastCast: input.lastCast,
      castDelay: input.castDelay,
      now: input.now,
    });
    if (ready) return slot;
  }
  return undefined;
}

/** The ready ability that fits the situation, the one it cast longest ago first. */
export function findSuitableAbility(
  input: AbilityChoiceInput,
  rng: () => number,
): { ability?: NpcAbility; abilitySlot?: string } {
  for (const [slot, spell] of byLeastRecent(input)) {
    if (isSpellCastable(input, spell) && isTargetSuitableForSpell(input, spell, rng)) {
      return { ability: spell as NpcAbility, abilitySlot: slot };
    }
  }
  return {};
}

/**
 * Where it can land the attack spell it will cast next: the first one off cooldown, in the same
 * order `findSuitableAbility` checks them. Undefined when none is ready.
 */
export function getNextSpellBand(input: AbilityChoiceInput): ShotBand | undefined {
  for (const [, spell] of byLeastRecent(input)) {
    const band = getCastingBand(input, spell?.base);
    if (band && isSpellCastable(input, spell)) return band;
  }
  return undefined;
}

/**
 * Where its longest-reaching attack spell that lands from afar can be cast, ready or not, as long
 * as it can pay for it. A caster holds that distance between casts rather than walk in to swing.
 */
export function getAffordableCastingBand(input: AbilityChoiceInput): ShotBand | undefined {
  let longest: ShotBand | undefined;
  for (const spell of Object.values(input.abilities)) {
    /* Made to land from afar, though it may cast it closer */
    const band = getCastingBand(input, spell?.base);
    if (
      !band ||
      !getSpellBand(spell?.base)?.min ||
      isWeaponStrike(spell?.base) ||
      !canAfford(input, spell) ||
      !isWorthCasting(input, spell)
    )
      continue;
    if (!longest || band.max > longest.max) longest = band;
  }
  return longest;
}

/** Where its longest-reaching attack spell can land from, ready or not. */
export function getLongestSpellBand(
  abilities: Record<string, NpcAbility | null | undefined>,
  bodies: SpellBodies = {},
): ShotBand | undefined {
  let longest: ShotBand | undefined;
  for (const spell of Object.values(abilities)) {
    const band = getSpellBand(spell?.base, bodies);
    if (band && (!longest || band.max > longest.max)) longest = band;
  }
  return longest;
}
