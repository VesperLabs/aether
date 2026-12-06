import { moveRicocheting } from "@/rules/movement";
import { getSpell } from "@/rules/spells";
import { distanceTo, type Point } from "@/rules/world";
import { wallsOf } from "@/client/scenes/ground-terrain";

/** What a spell on screen needs to bank off walls (`ricochet`) the way the server's does. */
interface FlyingSpell {
  scene: Phaser.Scene;
  x: number;
  y: number;
  velocityX: number;
  velocityY: number;
  spawnPoint: Point;
  ricochet?: { depth: number; bounciness?: number };
  /** How far below it its ground point is, where it meets walls. */
  groundOffset: number;
  /** How far it has flown, bounces and all. */
  travelled: number;
}

/**
 * Flies a ricocheting spell `seconds` on, by the same rule the server uses, so it bounces where the
 * server's does. Returns false for one that doesn't ricochet: the physics body flies those.
 */
export function flyRicocheting(spell: FlyingSpell, seconds: number) {
  const { ricochet } = spell;
  if (!ricochet) return false;
  const walls = wallsOf((spell.scene as { map?: Phaser.Tilemaps.Tilemap }).map);
  /* Its map not read yet: straight on, as any other spell flies */
  if (!walls) {
    const step = Math.hypot(spell.velocityX, spell.velocityY) * seconds;
    spell.x += spell.velocityX * seconds;
    spell.y += spell.velocityY * seconds;
    spell.travelled += step;
    return true;
  }
  const flown = moveRicocheting(walls, spell, { x: spell.velocityX, y: spell.velocityY }, seconds, {
    depth: ricochet.depth,
    bounciness: ricochet.bounciness,
    groundOffset: spell.groundOffset,
  });
  spell.velocityX = flown.velocity.x;
  spell.velocityY = flown.velocity.y;
  spell.travelled += flown.distance;
  return true;
}

/** How far a spell has got, for its range: along its bounces for a ricochet, else from its start. */
export const distanceFlown = (spell: FlyingSpell) =>
  spell.ricochet ? spell.travelled : distanceTo(spell, spell.spawnPoint);

type FlyingShot = {
  spell: Phaser.GameObjects.Sprite;
  spellName: string;
  velocityX: number;
  velocityY: number;
};

/** How fast a shot is going now, as a share of how fast it was thrown: less after each bounce. */
function speedShare(shot: FlyingShot): number {
  const { delivery } = getSpell(shot.spellName);
  const fullSpeed = "speed" in delivery ? delivery.speed : 0;
  return fullSpeed ? Math.hypot(shot.velocityX, shot.velocityY) / fullSpeed : 1;
}

/**
 * An upright spell (a ball) rolls the way it is going: mirrored while it heads left, so it never
 * seems to skid back off a wall, and tumbling as fast as it flies, slower after each bounce.
 */
export function rollWithFlight(shot: FlyingShot) {
  if (!getSpell(shot.spellName).look.upright) return;
  if (shot.velocityX) shot.spell.setFlipX(shot.velocityX < 0);
  shot.spell.anims.timeScale = speedShare(shot);
}

/**
 * How far a spinning shot (a shuriken) turns over `delta` ms, in radians, as fast as it flies as
 * a ball tumbles: none for one that doesn't spin. Added to its flight turn, which the droop draws
 * it at (see `droopSpentArrow`).
 */
export function spinTurn(shot: FlyingShot, delta: number): number {
  const turns = getSpell(shot.spellName).look.spins ?? 0;
  return turns ? (turns * speedShare(shot) * 2 * Math.PI * delta) / 1000 : 0;
}
