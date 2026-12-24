import Phaser from "phaser";
import type { SceneMain } from "@/client/scenes/main-scene";

const KEY = "steer-arrow";
/** Drawn this many times larger than shown and smoothed down, so it turns to any angle cleanly. */
const RES = 4;
/** How big it shows, px: a little rounded `)>` pointing right. */
const WIDTH = 6;
const HEIGHT = 10;
/** How far out past the shadow's rim it sits, px. */
const GAP = 2.5;
/** Share of the way to the steering angle it turns each frame, so it glides rather than twitches. */
const EASE = 0.35;

/** Gold, as the click marker frames a foe. */
const GOLD = 0xf5c542;

/* The chevron's corners, pointing right: bowed out toward the tip, then back, a `)` with a soft point */
const POINTS: [number, number][] = [
  [0.24, 0.13],
  [0.55, 0.3],
  [0.72, 0.5],
  [0.55, 0.7],
  [0.24, 0.87],
];

/**
 * A rounded gold chevron on a dark rim all the way round, smoothed instead of pixel-sharp. Drawn as
 * dots along its line, so the ends and corners are round and the rim wraps them too.
 */
function arrowTexture(scene: Phaser.Scene) {
  if (scene.textures.exists(KEY)) return KEY;
  const w = WIDTH * RES;
  const h = HEIGHT * RES;
  const g = scene.make.graphics({}, false);
  const trace = (radius: number) => {
    for (let i = 0; i < POINTS.length - 1; i++) {
      const [ax, ay] = POINTS[i];
      const [bx, by] = POINTS[i + 1];
      for (let t = 0; t <= 1; t += 0.05) {
        g.fillCircle((ax + (bx - ax) * t) * w, (ay + (by - ay) * t) * h, radius);
      }
    }
  };
  g.fillStyle(0x000000, 0.8);
  trace(RES * 1.05);
  g.fillStyle(GOLD, 1);
  trace(RES * 0.55);
  g.generateTexture(KEY, w, h);
  g.destroy();
  scene.textures.get(KEY).setFilter(Phaser.Textures.FilterMode.LINEAR);
  return KEY;
}

let arrow: Phaser.GameObjects.Image | undefined;
let shownAngle: number | undefined;

/**
 * The desktop joystick's only mark: a small arrow just past the rim of the hero's shadow, round on
 * the side it's being steered toward. It rides in the hero's rig, so it moves exactly with the
 * shadow. `angle` is in radians; undefined hides it.
 */
export function showSteerArrow(main: SceneMain, angle: number | undefined) {
  const hero = main.hero;
  if (angle === undefined || !hero?.shadow || !hero.rig) {
    arrow?.setVisible(false);
    shownAngle = undefined;
    return;
  }
  if (!arrow || !arrow.active || arrow.parentContainer !== hero.rig) {
    arrow?.destroy();
    arrow = main.add.image(0, 0, arrowTexture(main)).setScale(1 / RES);
    hero.rig.add(arrow);
  }
  /* Over the body, so it shows behind the hero too; the rig is restacked as the hero turns */
  hero.rig.bringToTop(arrow);
  /* Turn the short way round */
  shownAngle =
    shownAngle === undefined
      ? angle
      : shownAngle + Math.atan2(Math.sin(angle - shownAngle), Math.cos(angle - shownAngle)) * EASE;
  const shadow = hero.shadow;
  const rx = shadow.displayWidth / 2 + GAP;
  const ry = shadow.displayHeight / 2 + GAP;
  arrow
    .setVisible(true)
    .setRotation(shownAngle)
    .setPosition(shadow.x + Math.cos(shownAngle) * rx, shadow.y + Math.sin(shownAngle) * ry);
}
