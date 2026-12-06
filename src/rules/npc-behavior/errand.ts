import type { Rng } from "@/rules/world";
import type { NpcAction } from "./intents";

/*
 * Errands (picking up, selling, taking quests, putting gear on) take an NPC a moment, as they
 * take a player: it stops, turns to whoever it deals with, and only then does it. The pause is a
 * time to wait for, checked once a tick, so it costs no timers.
 */

/** How long each errand takes, ms: a range, so a crowd doesn't move in lockstep. */
const ERRAND_PAUSE_MS = {
  grab: [350, 700],
  equip: [600, 1100],
  sell: [1400, 2200],
  buy: [1000, 1600],
  acceptQuest: [1500, 2400],
  turnInQuest: [1500, 2400],
  talkTo: [1200, 2000],
  consume: [700, 1300],
  claimReward: [1200, 1800],
} as const;

export type ErrandType = keyof typeof ERRAND_PAUSE_MS;

/** The errand in progress: which one, and when it's done. */
export interface PendingErrand {
  key: string;
  doneAt: number;
}

/** What identifies an intent as an errand, so a changed mind starts the pause over. */
export function errandKey(action: NpcAction): string | undefined {
  switch (action.type) {
    case "grab":
      return `grab:${action.lootId}`;
    case "consume":
      return `consume:${action.itemId}`;
    case "sell":
    case "talkTo":
      return `${action.type}:${action.npcId}`;
    case "buy":
      return `buy:${action.npcId}:${action.slot}`;
    case "acceptQuest":
    case "turnInQuest":
      return `${action.type}:${action.npcId}:${action.questId}`;
    default:
      return undefined;
  }
}

/** A pause for `type`, somewhere in its range. */
export function errandPause(type: ErrandType, rng: Rng) {
  const [min, max] = ERRAND_PAUSE_MS[type];
  return min + Math.floor(rng() * (max - min));
}

/**
 * Where an errand stands this tick. `started` when it just began (turn to the keeper), `ready`
 * when its pause is over (do it now), and `pending` what to remember for the next tick.
 */
export function settleErrand(
  pending: PendingErrand | undefined,
  key: string,
  type: ErrandType,
  now: number,
  rng: Rng,
): { pending: PendingErrand | undefined; started: boolean; ready: boolean } {
  if (pending?.key !== key) {
    return { pending: { key, doneAt: now + errandPause(type, rng) }, started: true, ready: false };
  }
  if (now < pending.doneAt) return { pending, started: false, ready: false };
  return { pending: undefined, started: false, ready: true };
}

/** Done this many times running with the same keeper, an errand clearly isn't working. */
const ERRAND_REPEATS = 3;
/** How long it then leaves that keeper be, ms. */
export const ERRAND_AVOID_MS = 60_000;

/** The errand it last finished, and how many times running. */
export interface ErrandStreak {
  key: string;
  count: number;
  /** When it last finished it. */
  at: number;
}

/** Finished again within this long, ms, it is the same errand over again, not a new visit. */
const ERRAND_AGAIN_MS = 6000;

/**
 * Counts finished errands. The same one over and over means it does nothing (nothing it may sell,
 * a purchase refused): `giveUp` says to leave that keeper be for a while rather than stand there.
 */
export function countErrand(streak: ErrandStreak | undefined, key: string, now: number) {
  const again = streak?.key === key && now - streak.at <= ERRAND_AGAIN_MS;
  const count = again ? streak.count + 1 : 1;
  const giveUp = count >= ERRAND_REPEATS;
  return { streak: giveUp ? undefined : { key, count, at: now }, giveUp };
}

/** Whether it is leaving keeper `id` be, after errands with them came to nothing. */
export const isAvoiding = (avoiding: Record<string, number> | undefined, id: string, now: number) =>
  (avoiding?.[id] ?? -Infinity) > now;
