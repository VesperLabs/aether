import Phaser from "phaser";
import type { Player } from "./player";
import { feetOffsetOf } from "./feet";

/** One puff this often while lunging. */
const PUFF_EVERY_MS = 30;
const PUFF_COLOR = 0xd8d0c0;
const PUFF_ALPHA = 0.5;
const PUFF_RADIUS = 3;
/** Each puff swells to this many times its size as it rises and fades. */
const PUFF_GROWTH = 2.2;
/** How far a puff rises before it is gone, in pixels. */
const PUFF_RISE = 10;
const PUFF_FADE_MS = 450;
/** Puffs scatter this far around the feet, so the trail reads as dust, not a line. */
const PUFF_SPREAD = 4;

const lastPuff = new WeakMap<Player, number>();

/** Where the feet touch the ground: the bottom of the body as drawn (as footprints use). */
const feetYOf = (p: Player) => p.y + p.rig.y + feetOffsetOf(p);

/** While a lunge lasts: kick up dust at the player's feet that rises and fades behind them. */
export function trailDust(p: Player, now: number) {
  if (now - (lastPuff.get(p) ?? 0) < PUFF_EVERY_MS) return;
  lastPuff.set(p, now);
  leavePuff(p);
}

function leavePuff(p: Player) {
  const { scene } = p;
  const x = p.x + Phaser.Math.FloatBetween(-PUFF_SPREAD, PUFF_SPREAD);
  const y = feetYOf(p) + Phaser.Math.FloatBetween(-PUFF_SPREAD, PUFF_SPREAD) / 2;
  const puff = scene.add.circle(x, y, PUFF_RADIUS, PUFF_COLOR, PUFF_ALPHA * p.alpha);
  puff.setDepth(p.depth - 1);
  scene.tweens.add({
    targets: puff,
    y: y - PUFF_RISE,
    scale: PUFF_GROWTH,
    alpha: 0,
    duration: PUFF_FADE_MS,
    ease: "Quad.easeOut",
    onComplete: () => puff.destroy(),
  });
}

/** A dodge's scuff: this many specks, half off each side of the push. */
const SKID_SPECKS = 6;
/** Each speck is a square this many pixels across: crisp pixel dust, not a soft puff. */
const SKID_SPECK_SIZE = 2;
const SKID_ALPHA = 0.7;
/** How far a speck skids along the ground, and how high it hops on the way, in pixels. */
const SKID_REACH = [5, 10] as const;
const SKID_HOP = 3;
const SKID_MS = 260;

/**
 * A dodge pushing off: a few specks of dust scuffed out low from the feet, off both sides of
 * `angle` (radians, the way the feet push), each hopping once and settling as it fades.
 */
export function skidDust(p: Player, angle: number) {
  const { scene } = p;
  for (let i = 0; i < SKID_SPECKS; i++) {
    const side = i % 2 ? 1 : -1;
    const heading = angle + side * Phaser.Math.FloatBetween(0.5, 1.3);
    const reach = Phaser.Math.FloatBetween(...SKID_REACH);
    const from = { x: p.x + side * 2, y: feetYOf(p) };
    const speck = scene.add.rectangle(
      from.x,
      from.y,
      SKID_SPECK_SIZE,
      SKID_SPECK_SIZE,
      PUFF_COLOR,
      SKID_ALPHA * p.alpha,
    );
    speck.setDepth(p.depth + 1);
    scene.tweens.addCounter({
      from: 0,
      to: 1,
      duration: SKID_MS,
      ease: "Quad.easeOut",
      onUpdate: (tween) => {
        const t = tween.getValue() ?? 0;
        /* Along the ground (half height, as the view is tilted), with one hop up and down */
        const x = from.x + Math.cos(heading) * reach * t;
        const y = from.y + Math.sin(heading) * reach * t * 0.5 - SKID_HOP * Math.sin(t * Math.PI);
        speck.setPosition(Math.round(x), Math.round(y));
        speck.setAlpha(SKID_ALPHA * p.alpha * (1 - t));
      },
      onComplete: () => speck.destroy(),
    });
  }
}
