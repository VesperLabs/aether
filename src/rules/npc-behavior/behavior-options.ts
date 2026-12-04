import {
  DEFAULT_BEHAVIORS,
  DEFAULT_WANDER_RADIUS,
  type ActorBehaviors,
  type BehaviorId,
  type BehaviorOptions,
} from "@/content";
import type { NpcWeaponRanges } from "./range";
import { DEFAULT_NPC_CHARGE } from "./constants";

/** What reading an NPC's behaviors needs: its own, and what it carries. */
interface WithBehaviors {
  behaviors?: ActorBehaviors;
  weapons?: NpcWeaponRanges;
}

/** Its options for `id`, from its own behaviors over the defaults, or false when it lacks it. */
export function behaviorOptions<K extends BehaviorId>(
  npc: WithBehaviors,
  id: K,
): BehaviorOptions[K] | false {
  return npc.behaviors?.[id] ?? DEFAULT_BEHAVIORS[id] ?? false;
}

/** Goes after foes on sight, rather than only fighting back. */
export function isNpcAggressive(npc: WithBehaviors) {
  const fight = behaviorOptions(npc, "fight");
  return !!fight && fight.starts === "onSight";
}

/** Gets away from anyone who comes near (see the `skittish` behavior). */
export const isNpcSkittish = (npc: WithBehaviors) => !!behaviorOptions(npc, "skittish");

/**
 * Hunts mobs, as an adventurer does: it has no patch to keep to, so no leash pulls it home and it
 * doesn't walk back to heal after each fight.
 */
export const isNpcHunter = (npc: WithBehaviors) => !!behaviorOptions(npc, "hunt");

/** Never fights, not even when hit. */
export const isNpcPassive = (npc: WithBehaviors) => !behaviorOptions(npc, "fight");

/**
 * How an actor treats you, in one word, from its behaviors: `hostile` attacks on sight, `fightsBack`
 * only when hit, `skittish` flees when you come near, `harmless` never fights.
 */
export type NpcTemper = "hostile" | "fightsBack" | "skittish" | "harmless";

export function getNpcTemper(npc: WithBehaviors): NpcTemper {
  if (isNpcPassive(npc)) return isNpcSkittish(npc) ? "skittish" : "harmless";
  return isNpcAggressive(npc) ? "hostile" : "fightsBack";
}

/** Backs off from foes that close in: set by `keepAway`, else on when it holds a ranged weapon. */
export function keepsAway(npc: WithBehaviors) {
  const fight = behaviorOptions(npc, "fight");
  if (!fight) return false;
  return fight.keepAway ?? !!(npc.weapons?.handLeft || npc.weapons?.handRight);
}

/** How far it may wander from home before walking back, or undefined when it doesn't wander. */
export function wanderRadius(npc: WithBehaviors) {
  const wander = behaviorOptions(npc, "wander");
  return wander ? (wander.radius ?? DEFAULT_WANDER_RADIUS) : undefined;
}

/** Fires across walls and water instead of moving for a clear shot. */
export function shootsOverWalls(npc: WithBehaviors) {
  const fight = behaviorOptions(npc, "fight");
  return !!fight && !!fight.shootsOverWalls;
}

/** How far its attack number `step` charges, 0 to 1: its `charge` pattern, looping. */
export function getNpcCharge(npc: WithBehaviors, step = 0) {
  const fight = behaviorOptions(npc, "fight");
  const pattern = fight && fight.charge?.length ? fight.charge : DEFAULT_NPC_CHARGE;
  const charge = pattern[step % pattern.length] ?? 0;
  return Math.min(1, Math.max(0, charge));
}

/** `overrides` (a map spawn's) merged over `base` (the actor's), one behavior at a time. */
export function mergeBehaviors(base: ActorBehaviors = {}, overrides: ActorBehaviors = {}) {
  const merged: Record<string, unknown> = { ...base };
  for (const [id, options] of Object.entries(overrides)) {
    const current = merged[id] ?? DEFAULT_BEHAVIORS[id as BehaviorId];
    merged[id] = options && current ? { ...current, ...options } : options;
  }
  return merged as ActorBehaviors;
}
