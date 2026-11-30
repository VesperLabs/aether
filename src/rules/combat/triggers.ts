import { mergeTriggers } from "@/content";
import type { Rng } from "@/rules/loot";

export type TriggerEvent = "onAttackHit" | "onHurt" | "onShoot";

/** How likely a trigger is on a tap, as a share of its written chance. */
const TAP_PROC_SHARE = 0.25;

/** An item or buff effect that fires on `percent` of events. */
interface TriggerLike {
  event?: string;
  type?: string;
  name?: string;
  level?: number;
  percent?: number;
}

interface FiredTrigger {
  name: string;
  level: number;
  /** Who gets the buff: the one who fired the trigger or the other one in the fight. */
  target: "self" | "other";
}

/**
 * How much a hit's charge (0 to 1) scales the triggers it sets off, on either side: a tap a
 * quarter of their written chance, a full charge all of it, whatever the weapon. A hit with no
 * charge (a spell, an uncharged attack) leaves them as written.
 */
export function getProcScale(charge: number | undefined) {
  if (charge === undefined) return 1;
  const held = Math.min(1, Math.max(0, charge));
  return TAP_PROC_SHARE + (1 - TAP_PROC_SHARE) * held;
}

/** A trigger's chance, percent, at a hit's `getProcScale`. */
export function getProcChance(percent: number, scale: number) {
  return Math.min(100, percent * scale);
}

/** Share of its damage a pierced arrow keeps for the next foe, before its pierce's level. */
const PIERCE_BASE_KEEP = 0.5;
/** How much more each level of pierce keeps, up to `PIERCE_MAX_KEEP`. */
const PIERCE_KEEP_PER_LEVEL = 0.1;
const PIERCE_MAX_KEEP = 0.9;
/** However lucky, a shot passes through no more foes than this (five copies roll 100%). */
const MAX_PIERCES = 20;

/** Share of its damage a pierced arrow keeps from one foe to the next, at its pierce's level. */
export function getPierceKeep(level: number) {
  return Math.min(PIERCE_MAX_KEEP, PIERCE_BASE_KEEP + PIERCE_KEEP_PER_LEVEL * level);
}

/** What a shot's pierce rolled: how many foes it goes on through, and what it keeps each time. */
export interface ShotPierce {
  count: number;
  keep: number;
}

/**
 * A shot's pierce: its `onShoot` pierce triggers, merged as every trigger is, re-rolled at each
 * foe at the shot's charge (`getProcScale`) until one fails. The rolls are all made as the shot
 * leaves (the same odds), so the server can tell clients where it stops.
 */
export function rollPierce(
  triggers: Array<TriggerLike | null | undefined> | undefined,
  rng: Rng,
  scale = 1,
): ShotPierce {
  const pierce = mergeTriggers(triggers).find(
    (trigger) => trigger.event === "onShoot" && trigger.type === "pierce",
  );
  if (!pierce) return { count: 0, keep: 1 };
  const chance = getProcChance(pierce.percent, scale);
  let count = 0;
  while (count < MAX_PIERCES && rng() * 100 < chance) count++;
  return { count, keep: getPierceKeep(pierce.level) };
}

/**
 * Rolls every trigger of `event` once, copies of the same one merged first: two 15% Venomous
 * roll once at 30%, then scaled by the hit's charge (`getProcScale`). The hitter's
 * `onAttackHit` buffs land on itself and its debuffs on the victim; the victim's `onHurt` buffs
 * land on the victim itself ("self" is whoever owns it).
 */
export function rollTriggers(
  triggers: Array<TriggerLike | null | undefined> | undefined,
  event: TriggerEvent,
  rng: Rng,
  scale = 1,
): FiredTrigger[] {
  const fired: FiredTrigger[] = [];
  const matching = mergeTriggers(triggers).filter((trigger) => trigger.event === event);
  for (const { name, level, type, percent } of matching) {
    if (rng() * 100 >= getProcChance(percent, scale)) continue;
    if (type === "buff") fired.push({ name, level, target: "self" });
    if (type === "debuff" && event === "onAttackHit") fired.push({ name, level, target: "other" });
  }
  return fired;
}
