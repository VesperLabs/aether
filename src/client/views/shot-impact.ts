import type { HitMessage } from "@/network";

/*
 * Every flying shot is followed by the id the server gave it: others' shots arrive with it, the
 * hero's own is already flying and is told just after (`shotFired`), long before it reaches anyone.
 * The screen predicts the flight, never the outcome: a shot that reaches someone here parks on them,
 * and the server's hits on them, which name the shot, say whether it sticks or glances off.
 */

/** How a shot went on someone it reached: it landed, or they dodged or blocked it. */
type ShotOutcome = "hit" | "dodged" | "blocked";

/** The server's word on a shot reaching one victim: how it went, and where, from their feet. */
export interface ShotImpact {
  victimId: string;
  outcome: ShotOutcome;
  x: number;
  y: number;
}

/** What plays a parked shot's ending: the server's impact, or nothing when it never said. */
type Settle = (impact?: ShotImpact) => void;

interface Shot {
  id?: string;
  /** The hero's own, until the server names it: the key its attack was sent with. */
  key?: number;
  /** Still flying: stops it on `victimId`, because the server says it got there first. */
  stopOn: (victimId: string) => void;
  /** Still flying: sticks it in a spell lying in the world (a bomb) the server says it struck. */
  stickIn?: (spellId: string) => void;
  isFlying: boolean;
  /** A shot whose pierce went off: how many more foes it goes through, and who it passed. */
  pierce?: { left: number; passed: Set<string> };
  /** Stopped on someone here, waiting for the server's word. */
  parked?: { victimId: string; settle: Settle };
}

const shots = new WeakMap<object, Shot>();
const byId = new Map<string, Shot>();
/** The hero's shots the server hasn't named yet, by the key their attack was sent with. */
const unnamed = new Map<number, Shot>();
let lastKey = 0;

function identify(shot: Shot, id: string | null | undefined, pierces = 0) {
  if (pierces > 0) shot.pierce = { left: pierces, passed: new Set() };
  if (!id) return;
  shot.id = id;
  byId.set(id, shot);
}

function forget(shot: Shot) {
  if (shot.id) byId.delete(shot.id);
  if (shot.key !== undefined) unnamed.delete(shot.key);
}

/** A flying shot appeared: followed by its id when it has one, or once the server names it. */
export function followShot(
  key: object,
  {
    id,
    pierces,
    stopOn,
    stickIn,
  }: { id?: string | null; pierces?: number; stopOn: Shot["stopOn"]; stickIn?: Shot["stickIn"] },
) {
  const shot: Shot = { stopOn, stickIn, isFlying: true };
  shots.set(key, shot);
  identify(shot, id, pierces);
}

/** A key for the hero's next attack, sent with it so `shotFired` names the right shot. */
export const nextShotKey = () => ++lastKey;

/** The hero just loosed `key` with the attack sent as `shotKey`: `shotFired` names it. */
export function awaitShotId(shotKey: number, key: object) {
  const shot = shots.get(key);
  if (!shot) return;
  shot.key = shotKey;
  unnamed.set(shotKey, shot);
}

/** The server named the hero's shot from the attack sent as `shotKey`, and gave its pierce. */
export function nameShot(shotKey: number, id: string, pierces?: number) {
  const shot = unnamed.get(shotKey);
  if (!shot) return;
  unnamed.delete(shotKey);
  shot.key = undefined;
  identify(shot, id, pierces);
  if (!shot.isFlying && !shot.parked) forget(shot);
}

/**
 * Whether a shot reaching foe `id` goes on through them (and so leaves them behind for good), or
 * stops there: as many as the server rolled, each counted once.
 */
export const piercesFoe = (key: object, id: string) => passes(shots.get(key), id);

function passes(shot: Shot | undefined, id: string) {
  const pierce = shot?.pierce;
  if (!pierce) return false;
  if (pierce.passed.has(id)) return true;
  if (pierce.left <= 0) return false;
  pierce.left--;
  pierce.passed.add(id);
  return true;
}

/** The shot stopped on `victimId` here: `settle` plays how it went once the server says. */
export function parkShot(key: object, victimId: string, settle: Settle) {
  const shot = shots.get(key);
  if (!shot) return settle();
  shot.isFlying = false;
  shot.parked = { victimId, settle };
}

/** A parked shot ends: with the server's impact, or (out of range or time, or its victim gone) none. */
export function settleShot(key: object, impact?: ShotImpact) {
  const shot = shots.get(key);
  if (shot) settle(shot, impact);
}

function settle(shot: Shot, impact?: ShotImpact) {
  const parked = shot.parked;
  shot.parked = undefined;
  forget(shot);
  parked?.settle(impact);
}

/** The flight is over without stopping on anyone. */
export function endFlight(key: object) {
  const shot = shots.get(key);
  if (!shot) return;
  shot.isFlying = false;
  if (!shot.parked) forget(shot);
}

/** How the hits rolled on one victim went: dodged, blocked, or it hit. */
function outcomeOf(hits: readonly HitMessage[]): ShotOutcome {
  if (hits.some((hit) => hit.type === "miss")) return "dodged";
  if (hits.some((hit) => hit.type === "block")) return "blocked";
  return "hit";
}

/** The shots the server's hits name, one impact per shot and victim. */
function impactsIn(hits: readonly HitMessage[]) {
  const impacts = new Map<string, { id: string; impact: ShotImpact; hits: HitMessage[] }>();
  for (const hit of hits) {
    if (!hit.shot) continue;
    const key = `${hit.shot.id}:${hit.to}`;
    const entry = impacts.get(key) ?? {
      id: hit.shot.id,
      impact: { victimId: hit.to, outcome: "hit", x: hit.shot.x, y: hit.shot.y },
      hits: [],
    };
    entry.hits.push(hit);
    impacts.set(key, entry);
  }
  return [...impacts.values()].map(({ id, impact, hits: own }) => ({
    id,
    impact: { ...impact, outcome: outcomeOf(own) },
  }));
}

/**
 * Plays the server's word on every shot its hits name. A parked shot sticks or glances off where
 * the server says, or vanishes when the server hit someone else (this screen was out of date). One
 * still flying stops on them now, unless it pierces them.
 */
export function playShotImpacts(hits: readonly HitMessage[]) {
  for (const { id, impact } of impactsIn(hits)) {
    const shot = byId.get(id);
    if (!shot || shot.pierce?.passed.has(impact.victimId)) continue;
    if (shot.parked) {
      settle(shot, shot.parked.victimId === impact.victimId ? impact : undefined);
      continue;
    }
    if (!shot.isFlying || passes(shot, impact.victimId)) continue;
    shot.stopOn(impact.victimId);
    if (shot.parked) settle(shot, impact);
  }
}

/** The server says shot `shotId` struck spell `spellId` lying in the world (a bomb) and stuck in it. */
export function stickShotIn(shotId: string, spellId: string) {
  const shot = byId.get(shotId);
  if (shot?.isFlying) shot.stickIn?.(spellId);
}
