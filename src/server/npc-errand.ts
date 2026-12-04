import {
  countErrand,
  ERRAND_AVOID_MS,
  errandKey,
  errandPause,
  settleErrand,
  type ErrandType,
  type NpcAction,
  type NpcDecision,
} from "@/rules/npc-behavior";
import type { Npc } from "./npc";
import { equipUpgrades } from "./npc-equip";

/*
 * An NPC's errands take a moment, as a player's do: it stops, the keeper turns to it, and only
 * when the pause is over does the sale, quest or pickup go through. All of it is a time compared
 * once a tick, never a timer, so a crowd of adventurers costs the server nothing extra.
 */

/** The keeper an errand is with, if it is with one. */
const keeperOf = (action: NpcAction) => ("npcId" in action ? action.npcId : undefined);

/**
 * Whether `action` may go through this tick. An errand holds it until its pause is over; anything
 * else (a swing, a door) goes straight through and drops a half-done errand.
 */
export function errandReady(npc: Npc, action: NpcAction): boolean {
  const key = errandKey(action);
  if (!key) {
    if (action.type !== "idle" || npc.errand) endErrand(npc);
    return true;
  }
  if (npc.errand && npc.errand.key !== key) endErrand(npc);
  const now = npc.world.now();
  const settled = settleErrand(npc.errand, key, action.type as ErrandType, now, npc.rng);
  if (settled.started) startErrand(npc, action, settled.pending!);
  else if (settled.pending) npc.errand = { ...npc.errand, ...settled.pending };
  faceKeeper(npc);
  if (!settled.ready) return false;
  noteDone(npc, key, npc.errand?.keeperId);
  endErrand(npc);
  return true;
}

/** Over and over with the same keeper, to no end: it leaves them be for a while. */
function noteDone(npc: Npc, key: string, keeperId: string | undefined) {
  const { streak, giveUp } = countErrand(npc.errandStreak, key, npc.world.now());
  npc.errandStreak = streak;
  if (giveUp && keeperId) {
    npc.avoiding = { ...npc.avoiding, [keeperId]: npc.world.now() + ERRAND_AVOID_MS };
  }
}

/** Begins the pause, and has the keeper stop and turn to it, as it would for a player. */
function startErrand(npc: Npc, action: NpcAction, pending: { key: string; doneAt: number }) {
  npc.vx = 0;
  npc.vy = 0;
  const keeperId = keeperOf(action);
  npc.errand = { ...pending, keeperId };
  const keeper = keeperId ? npc.world.npcs[keeperId] : undefined;
  if (keeper && !keeper.talkingIds.includes(npc.id)) keeper.talkingIds.push(npc.id);
}

/** Done, or called off (it died): the keeper is free to turn back to its own business. */
export function endErrand(npc: Npc) {
  const keeperId = npc.errand?.keeperId;
  npc.errand = undefined;
  const keeper = keeperId ? npc.world.npcs[keeperId] : undefined;
  const at = keeper?.talkingIds.indexOf(npc.id) ?? -1;
  if (keeper && at !== -1) keeper.talkingIds.splice(at, 1);
}

function faceKeeper(npc: Npc) {
  const keeper = npc.errand?.keeperId ? npc.world.npcs[npc.errand.keeperId] : undefined;
  if (keeper) npc.faceTarget(keeper);
}

/** After getting something (a pickup, a reward), it looks it over a moment before putting it on. */
export function equipSoon(npc: Npc) {
  if (!npc.behaviors?.equip) return;
  npc.equipAt ??= npc.world.now() + errandPause("equip", npc.rng);
}

/**
 * Stands still while it puts gear on, unless a fight comes first; the gear goes on once the
 * moment is up. True while it is still busy.
 */
export function isBusyEquipping(npc: Npc, decision: Pick<NpcDecision, "lockedPlayerId">) {
  if (npc.equipAt === undefined || decision.lockedPlayerId) return false;
  if (npc.world.now() < npc.equipAt) return true;
  npc.equipAt = undefined;
  equipUpgrades(npc);
  return false;
}
