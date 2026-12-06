import { getBody } from "@/content";
import { OUT_OF_COMBAT_MS } from "./constants";
import {
  getFreeHand,
  hasRangedWeapon,
  hasRangedWeaponLeft,
  hasRangedWeaponRight,
  hasShieldLeft,
  hasShieldRight,
  hasWeaponLeft,
  hasWeaponRight,
  isBareHanded,
  isDualWielding,
  type WeaponHolder,
} from "./weapons";

export interface Cooldown {
  /** Total length of the cooldown. */
  cooldown: number;
  timeRemaining: number;
  timeElapsed: number;
  percentageRemaining: number;
  isReady: boolean;
}

/** How far through a cooldown that started at `lastUsed` we are at `now`. */
export function getCooldown(cooldown: number, lastUsed: number, now: number): Cooldown {
  const timeElapsed = now - lastUsed;
  const timeRemaining = Math.max(cooldown - timeElapsed, 0);
  const percentageRemaining = (timeRemaining / cooldown) * 100;
  const isReady = percentageRemaining === 0;
  return { cooldown, timeRemaining, timeElapsed, percentageRemaining, isReady };
}

/**
 * How long swing `count` takes to recover: each weapon has its own delay, so a dual-wielder's
 * left-hand swing (2) waits on the left weapon (`offHandAttackDelay`, see `calculateStats`).
 */
export function getSwingDelay(
  stats: { attackDelay: number; offHandAttackDelay?: number },
  count: number | undefined,
) {
  return (count === 2 && stats.offHandAttackDelay) || stats.attackDelay;
}

export interface AttackReadyInput {
  /** The delay of the last swing, from `getSwingDelay`. */
  attackDelay: number;
  lastAttack: number;
  now: number;
}

export function checkAttackReady({ attackDelay, lastAttack, now }: AttackReadyInput) {
  return getCooldown(attackDelay, lastAttack, now);
}

/** True once `OUT_OF_COMBAT_MS` have passed since the last damage dealt or taken. */
export function isOutOfCombat(lastCombat: number, now: number) {
  return now - lastCombat > OUT_OF_COMBAT_MS;
}

/**
 * Which swing comes next: dual-wielders and bare fists alternate the right hand (1) and the left
 * (2); everyone else, and bows, always swing 1.
 */
export function getNextAttackCount(lastAttackCount: number | undefined, character: WeaponHolder) {
  if (hasRangedWeapon(character)) return 1;
  if (!isDualWielding(character) && !isBareHanded(character)) return 1;
  return lastAttackCount === 1 ? 2 : 1;
}

/** Whether a character has the resources for these costs. HP must stay above its cost, so paying can't kill. */
export function canAffordCosts(
  stats: { hp?: number; mp?: number } | null | undefined,
  costs: { hp?: number; mp?: number },
) {
  return (stats?.mp ?? 0) >= (costs.mp ?? 0) && (stats?.hp ?? 0) > (costs.hp ?? 0);
}

/** The part of an ability its costs come from: how it casts, never its stats. */
export interface CostedAbility {
  cast?: { mpCost?: number; hpCost?: number } | null;
}

/** What an ability (a spell, a ball) costs to use, from its `cast`. Missing costs are 0. */
export function getAbilityCosts(ability: CostedAbility | null | undefined) {
  const cast = ability?.cast;
  return { mp: cast?.mpCost || 0, hp: cast?.hpCost || 0 };
}

export interface AttackActionInput {
  /** What the character is doing now (kept when it can't animate an attack). */
  action: string;
  /** The ability being used, already looked up (see `getAbilityDetails`). */
  ability?: Record<string, any>;
  count: number;
}

export type AttackAction = { action: string; spellName: string } & Record<string, any>;

/**
 * The attack pose a cast shows: the hand holding a weapon, else an empty one, the right if both
 * qualify. A shield hand only for a shield skill (`withShield`: shield charge), which leads with it.
 * Undefined for bodies without attack animations.
 */
export function getCastAction(character: WeaponHolder, withShield = false) {
  if (!getBody(character.profile?.race).attackAnims) return;
  if (withShield && hasShieldRight(character)) return "attack_right";
  if (withShield && hasShieldLeft(character)) return "attack_left";
  if (hasWeaponRight(character)) return "attack_right";
  if (hasWeaponLeft(character)) return "attack_left";
  if (!hasShieldRight(character)) return "attack_right";
  if (!hasShieldLeft(character)) return "attack_left";
}

/**
 * The animation a character shows for an action: an attack is its standing frames on a body that
 * has no attack animations, while the action itself still says which hand swings.
 */
export function getShownAction(race: string | undefined, action: string) {
  return action.startsWith("attack") && !getBody(race).attackAnims ? "stand" : action;
}

/** Which hand swings, and which spell the swing is, for attack number `count` (1 or 2). */
export function getAttackActionName(
  character: WeaponHolder,
  { action: currentAction, ability, count }: AttackActionInput,
): AttackAction {
  let spellName = "attack-melee";
  let action = currentAction;

  /* Every body picks its hand the same way, so attacks alternate; one without attack animations
     just shows its standing frames for them (see `getShownAction`). */
  const freeHand = getFreeHand(character);
  if (freeHand) {
    const hand = count === 2 && isBareHanded(character) ? "handLeft" : freeHand;
    action = hand === "handRight" ? "attack_right" : "attack_left";
    spellName = ability?.base ?? "attack-melee";
  } else if (count === 1) {
    if (hasWeaponRight(character)) {
      action = "attack_right";
      spellName =
        ability?.base ?? (hasRangedWeaponRight(character) ? "attack-ranged" : "attack-melee");
    } else if (hasWeaponLeft(character)) {
      action = "attack_left";
      spellName =
        ability?.base ?? (hasRangedWeaponLeft(character) ? "attack-ranged" : "attack-melee");
    }
  } else if (count === 2 && hasWeaponLeft(character)) {
    action = "attack_left";
    spellName =
      ability?.base ?? (hasRangedWeaponRight(character) ? "attack-ranged" : "attack-melee");
  }

  return { ...ability, action, spellName };
}
