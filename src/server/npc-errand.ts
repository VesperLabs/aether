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
import { equipUpgrades, hasGearToChange } from "./npc-equip";
import { hushNarration, narrateErrand } from "./speech-bubble";

/*
 * An NPC's errands take a moment, as a player's do: it stops, the keeper turns to it, and only
 * when the pause is over does the sale, quest or pickup go through. All of it is a time compared
 * once a tick, never a timer, so a crowd of adventurers costs the server nothing extra. One that
 * `narrate`s shows the errand's icon over its head for exactly that pause.
 */

/** An intent that is an errand. */
type ErrandAction = NpcAction & { type: ErrandType };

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
  if (settled.started) startErrand(npc, action as ErrandAction, settled.pending!);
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
function startErrand(npc: Npc, action: ErrandAction, pending: { key: string; doneAt: number }) {
  narrateErrand(npc, action.type);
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
  if (npc.errand) hushNarration(npc);
  npc.errand = undefined;
  const keeper = keeperId ? npc.world.npcs[keeperId] : undefined;
  const at = keeper?.talkingIds.indexOf(npc.id) ?? -1;
  if (keeper && at !== -1) keeper.talkingIds.splice(at, 1);
}

function faceKeeper(npc: Npc) {
  const keeper = npc.errand?.keeperId ? npc.world.npcs[npc.errand.keeperId] : undefined;
  if (keeper) npc.faceTarget(keeper);
}

/**
 * After getting something (a pickup, a purchase, a reward), it looks it over a moment before
 * putting it on: only when there is something to put on or move, so the bag never shows for nothing.
 */
export function equipSoon(npc: Npc) {
  if (npc.equipAt === undefined && !hasGearToChange(npc)) return;
  npc.equipAt ??= npc.world.now() + errandPause("equip", npc.rng);
  narrateErrand(npc, "equip");
}

/**
 * Puts gear on once the moment is up, the bag over its head until then. It stands still for it,
 * unless a fight comes: then it keeps fighting and gets the gear on as it goes. True while it
 * stands still for it.
 */
export function isBusyEquipping(npc: Npc, decision: Pick<NpcDecision, "lockedPlayerId">) {
  if (npc.equipAt === undefined) return false;
  if (npc.world.now() < npc.equipAt) {
    narrateErrand(npc, "equip");
    return !decision.lockedPlayerId;
  }
  npc.equipAt = undefined;
  hushNarration(npc);
  equipUpgrades(npc);
  return false;
}
