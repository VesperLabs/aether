import { getBody, isRangedType, RANGED_TYPES } from "@/content";
import { RANGE_MULTIPLIER, UNARMED_RANGE } from "./constants";

/** What a hand is holding. Only the fields the weapon rules read. */
interface HeldItem {
  type?: string;
  /** Its gear family: "dagger", "fist" (a katar), "sword". */
  base?: string;
  stats?: { range?: number } | null;
}

interface HandEquipment {
  handLeft?: HeldItem | null;
  handRight?: HeldItem | null;
}

/** Which of a character's equipment sets to look at: what is shown, or everything worn. */
export type EquipmentKey = "visibleEquipment" | "equipment";

/** A character as far as the weapon queries go: its equipment and its race. */
export interface WeaponHolder {
  visibleEquipment?: HandEquipment | null;
  equipment?: HandEquipment | null;
  profile?: { race?: string } | null;
}

export type Hand = "handLeft" | "handRight";

const WEAPON_TYPES = ["weapon", ...RANGED_TYPES];

export function hasWeaponLeft(character: WeaponHolder, key: EquipmentKey = "visibleEquipment") {
  return WEAPON_TYPES.includes(character?.[key]?.handLeft?.type as string);
}

/**
 * Only a body with both hands punches. Any other (a crab, a one-handed beast) always counts as
 * armed in its right hand: its claws, teeth and so on, swung from its body as its sprite shows,
 * unless it holds something there.
 */
export function hasWeaponRight(character: WeaponHolder, key: EquipmentKey = "visibleEquipment") {
  return WEAPON_TYPES.includes(character?.[key]?.handRight?.type as string) || !canPunch(character);
}

/** A body with both hands fights bare-handed with its fists; any other uses what its sprite shows. */
function canPunch(character: WeaponHolder) {
  const body = getBody(character.profile?.race);
  return body.handLeft && body.handRight;
}

export function hasWeapon(character: WeaponHolder, key: EquipmentKey = "visibleEquipment") {
  return hasWeaponLeft(character, key) || hasWeaponRight(character, key);
}

export function hasShieldLeft(character: WeaponHolder, key: EquipmentKey = "visibleEquipment") {
  return character?.[key]?.handLeft?.type === "shield";
}

export function hasShieldRight(character: WeaponHolder, key: EquipmentKey = "visibleEquipment") {
  return character?.[key]?.handRight?.type === "shield";
}

export function hasShield(character: WeaponHolder, key: EquipmentKey = "visibleEquipment") {
  return hasShieldLeft(character, key) || hasShieldRight(character, key);
}

export function hasRangedWeaponLeft(
  character: WeaponHolder,
  key: EquipmentKey = "visibleEquipment",
) {
  return isRangedType(character?.[key]?.handLeft?.type);
}

export function hasRangedWeaponRight(
  character: WeaponHolder,
  key: EquipmentKey = "visibleEquipment",
) {
  return isRangedType(character?.[key]?.handRight?.type);
}

/**
 * The icon a character's shot flies as: a plain shot is what the weapon looses (a crossbow's bolt,
 * a bow's arrow), any other spell its own `icon`.
 */
export function getShotIcon(character: WeaponHolder, spellName = "attack-ranged", icon = "arrow") {
  if (spellName !== "attack-ranged") return icon;
  const { handLeft, handRight } = character?.visibleEquipment ?? {};
  return handLeft?.type === "crossbow" || handRight?.type === "crossbow" ? "bolt" : "arrow";
}

export function hasRangedWeapon(character: WeaponHolder, key: EquipmentKey = "visibleEquipment") {
  return hasRangedWeaponLeft(character, key) || hasRangedWeaponRight(character, key);
}

export function hasMeleeWeaponLeft(
  character: WeaponHolder,
  key: EquipmentKey = "visibleEquipment",
) {
  return character?.[key]?.handLeft?.type === "weapon";
}

export function hasMeleeWeaponRight(
  character: WeaponHolder,
  key: EquipmentKey = "visibleEquipment",
) {
  return character?.[key]?.handRight?.type === "weapon";
}

export function hasMeleeWeapon(character: WeaponHolder, key: EquipmentKey = "visibleEquipment") {
  return hasMeleeWeaponLeft(character, key) || hasMeleeWeaponRight(character, key);
}

export function isDualWielding(character: WeaponHolder, key: EquipmentKey = "visibleEquipment") {
  return hasWeaponLeft(character, key) && hasWeaponRight(character, key);
}

/** Double shields, or a bow together with anything else in the other hand, can't attack. */
export function hasAttackableWeapons(
  character: WeaponHolder,
  key: EquipmentKey = "visibleEquipment",
) {
  const hasDoubleShields = hasShieldLeft(character, key) && hasShieldRight(character, key);
  if (hasDoubleShields) return false;
  /* A bow takes both hands; a crossbow leaves one free, but only for a shield */
  const { handLeft, handRight } = character?.[key] ?? {};
  for (const [shooter, other] of [
    [handLeft, handRight],
    [handRight, handLeft],
  ]) {
    if (!isRangedType(shooter?.type) || !other) continue;
    if (shooter?.type !== "crossbow" || other.type !== "shield") return false;
  }
  return true;
}

/** The weapon families a dagger skill (backstab) takes: daggers, and katars (the `fist` family). */
const DAGGER_BASES = ["dagger", "fist"];

/**
 * Whether a hand holds what a skill needs: a melee weapon, a shield, or a dagger or katar. Ranged
 * is never checked.
 */
export function hasVisibleWeaponType(
  character: WeaponHolder,
  weaponType: "melee" | "shield" | "dagger" | "ranged",
  key: EquipmentKey = "visibleEquipment",
) {
  if (weaponType === "shield") return hasShield(character, key);
  if (weaponType === "dagger") {
    const { handLeft, handRight } = character?.[key] ?? {};
    return [handLeft, handRight].some((held) => DAGGER_BASES.includes(held?.base as string));
  }
  return (
    weaponType === "melee" && hasAttackableWeapons(character, key) && hasMeleeWeapon(character, key)
  );
}

/** Nothing in either hand: both fists are free, so punches alternate like dual-wielded swings. */
export function isBareHanded(character: WeaponHolder) {
  return !hasWeapon(character) && !hasShield(character);
}

/** The hand an unarmed character punches with, the right if it can. None with a weapon or two shields. */
export function getFreeHand(character: WeaponHolder): Hand | undefined {
  if (hasWeapon(character)) return undefined;
  if (!hasShieldRight(character)) return "handRight";
  return hasShieldLeft(character) ? undefined : "handLeft";
}

/** Anyone can attack with a weapon or a free fist. */
export function canAttack(character: WeaponHolder) {
  return hasWeapon(character) || !!getFreeHand(character);
}

/** Reach of the weapon in a hand, in pixels. Without a weapon range it's the body plus a little. */
export function getWeaponRange(
  character: Pick<WeaponHolder, "visibleEquipment"> & { bodySize: number },
  hand: Hand = "handLeft",
) {
  const weaponRange = character?.visibleEquipment?.[hand]?.stats?.range;
  if (weaponRange) {
    return (character?.visibleEquipment?.[hand]?.stats?.range || 1) * RANGE_MULTIPLIER;
  }
  return UNARMED_RANGE + character.bodySize;
}
