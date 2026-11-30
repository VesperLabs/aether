import type Phaser from "phaser";

/*
 * Arrows stop in the first foe they meet unless their bow's pierce proc went off. The server rolls
 * it as the shot leaves (how many foes it goes on through): others' shots arrive with it, the
 * hero's own is already flying and is told just after (`shotPierces`), long before it reaches anyone.
 */

/** Shots whose pierce went off: how many more foes each goes through, and who it already passed. */
const piercing = new WeakMap<object, { left: number; passed: Set<string> }>();
/** Each shooter's latest shot, for the server's word on it. */
const lastShots = new WeakMap<object, Phaser.GameObjects.Container>();

/** A shot just left `shooter`: remembered, and given its pierce if the server already said. */
export function trackShot(shooter: object, shot: Phaser.GameObjects.Container, pierces = 0) {
  lastShots.set(shooter, shot);
  if (pierces > 0) piercing.set(shot, { left: pierces, passed: new Set() });
}

/** The server says `shooter`'s latest shot goes on through `count` foes. */
export function markLastShotPiercing(shooter: object, count: number) {
  const shot = lastShots.get(shooter);
  if (shot) piercing.set(shot, { left: count, passed: new Set() });
}

/**
 * Whether a shot reaching foe `id` goes on through them (and so leaves them behind for good), or
 * stops there: as many as the server rolled, each counted once.
 */
export function piercesFoe(shot: object, id: string) {
  const pierce = piercing.get(shot);
  if (!pierce) return false;
  if (pierce.passed.has(id)) return true;
  if (pierce.left <= 0) return false;
  pierce.left--;
  pierce.passed.add(id);
  return true;
}
