import Phaser from "phaser";
import type { Player } from "./player";
import { endOnDeath } from "./end-on-death";

const DOME_COLOR = 0xffffff;
/** Alpha at the dome's leading edge; it fades to nothing toward the back. */
const DOME_ALPHA = 0.3;
/** The dome's radius on a small body; a wider one gets a wider dome (`getDomeRadius`). */
const DOME_RADIUS = 22;
/** How far the dome reaches past each side of the body's hit box. */
const DOME_PAST_SIDES = 6;
/** Squashed along the lunge, so the half sphere reads as a shallow cap pushed through the air. */
const DOME_DEPTH_SCALE = 0.85;
/** Vertical slices the fade is drawn in, back to front. */
const DOME_SLICES = 32;
const DOME_FADE_MS = 80;
/** Shown at least this long from the lunge's start, so one that stops on a foe at once still shows. */
const DOME_MIN_MS = 120;

const domes = new WeakMap<Player, Phaser.GameObjects.Graphics>();
const fading = new WeakSet<Phaser.GameObjects.Graphics>();

/** While a lunge lasts: a translucent half sphere in front of the player, faded out after. */
export function updateVortex(p: Player, isLunging: boolean) {
  let dome = domes.get(p);
  const isShown = isLunging || Date.now() - (p.state.lungeAt ?? -Infinity) < DOME_MIN_MS;
  if (!isShown) {
    if (!dome) return;
    /* Keeps following the player while it fades, so it never lingers behind as a second dome */
    if (!fading.has(dome)) fadeOut(p, dome);
  } else if (!dome?.active || fading.has(dome)) {
    if (dome) removeDome(p, dome);
    dome = createDome(p);
    domes.set(p, dome);
  }
  const angle = p.state.lungeAngle ?? 0;
  /* Its flat back sits at the front of the body's feet, whatever their size */
  const ahead = p.bodySize;
  /* A child of the player, offset like the rig, so it moves with the body every frame */
  dome.setPosition(
    p.rig.x + Math.cos(angle) * ahead,
    p.rig.y + p.bodyOffsetY + Math.sin(angle) * ahead,
  );
  dome.setRotation(angle);
  /* Behind the body when heading up the screen, so it never covers the head */
  if (Math.sin(angle) < 0) p.sendToBack(dome);
  else p.bringToTop(dome);
}

/** As wide as the body's hit box and a little more, as its hit is (`getLungeHit`). */
function getDomeRadius(p: Player) {
  return Math.max(DOME_RADIUS, p.hitBoxSize.width / 2 + DOME_PAST_SIDES);
}

/** Local +x is the lunge direction: the flat back at x = 0, the rounded front at x = radius. */
function createDome(p: Player) {
  const dome = p.scene.make.graphics({}, false);
  p.add(dome);
  const radius = getDomeRadius(p);
  const step = radius / DOME_SLICES;
  for (let i = 0; i < DOME_SLICES; i++) {
    const x = i * step;
    const mid = x + step / 2;
    const halfHeight = Math.sqrt(radius ** 2 - mid ** 2);
    /* Brightest at the front, where the surface is seen edge-on, clear at the back */
    const t = (i + 1) / DOME_SLICES;
    dome.fillStyle(DOME_COLOR, DOME_ALPHA * t ** 1.5);
    dome.fillRect(x, -halfHeight, step, halfHeight * 2);
  }
  /* A thin rim along the leading curve */
  dome.lineStyle(1, DOME_COLOR, DOME_ALPHA);
  dome.beginPath();
  dome.arc(0, 0, radius, -Math.PI / 2, Math.PI / 2);
  dome.strokePath();
  dome.setScale(DOME_DEPTH_SCALE, 1);
  endOnDeath(p, { destroy: () => removeDome(p, dome), once: (e, fn) => dome.once(e, fn) });
  return dome;
}

function fadeOut(p: Player, dome: Phaser.GameObjects.Graphics) {
  fading.add(dome);
  p.scene.tweens.add({
    targets: dome,
    alpha: 0,
    duration: DOME_FADE_MS,
    onComplete: () => removeDome(p, dome),
  });
}

function removeDome(p: Player, dome: Phaser.GameObjects.Graphics) {
  if (domes.get(p) === dome) domes.delete(p);
  p.scene.tweens.killTweensOf(dome);
  dome.destroy();
}
