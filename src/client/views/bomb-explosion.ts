import Phaser from "phaser";
import { addLight } from "./lights";

/** The fire hit animation's frame, px square: scaled to the blast. */
const FIRE_FRAME = 96;
/** How long the flash ring takes to spread and fade, and the light to die down, ms. */
const FLASH_MS = 220;
const LIGHT_MS = 450;
/** Over everyone near it: the blast goes up, not along the ground. */
const BLAST_DEPTH_LEAD = 60;

/**
 * A bomb going up at `at`, `radius` px across in the world: a white-hot ring that spreads to the
 * blast's edge and fades, the fire hit animation swelling at its middle, and a flash of firelight.
 * Visual only.
 */
export function playExplosion(scene: Phaser.Scene, at: { x: number; y: number }, radius: number) {
  const depth = 100 + at.y + BLAST_DEPTH_LEAD;
  const ring = scene.add.graphics({ x: at.x, y: at.y }).setDepth(depth);
  const flash = { t: 0 };
  scene.tweens.add({
    targets: flash,
    t: 1,
    duration: FLASH_MS,
    ease: "Cubic.easeOut",
    onUpdate: () => {
      ring.clear();
      /* A squat ring, as the ground is seen from above */
      const r = radius * (0.3 + 0.7 * flash.t);
      ring.fillStyle(0xfff1c0, 0.55 * (1 - flash.t)).fillEllipse(0, 0, r * 2, r * 1.2);
      ring.lineStyle(2, 0xffb347, 1 - flash.t).strokeEllipse(0, 0, r * 2, r * 1.2);
    },
    onComplete: () => ring.destroy(),
  });

  const fire = scene.add
    .sprite(at.x, at.y - radius * 0.35, "spell-anim-hits")
    .setDepth(depth + 1)
    .setScale((radius * 1.6) / FIRE_FRAME);
  fire.play("spell-anim-hits-fire");
  fire.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => fire.destroy());

  const light = { intensity: 1 };
  const removeLight = addLight({
    position: () => at,
    radius: radius * 4,
    color: 0xffa040,
    get intensity() {
      return light.intensity;
    },
  });
  scene.tweens.add({
    targets: light,
    intensity: 0,
    duration: LIGHT_MS,
    ease: "Quad.easeIn",
    onComplete: removeLight,
  });
  scene.cameras.main.shake(120, 0.004);
}
