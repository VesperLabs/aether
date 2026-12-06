import type Phaser from "phaser";
import { addLight } from "./lights";

/** How far a glint's light reaches at its brightest, in pixels: a pinprick, not a lamp. */
const GLINT_LIGHT_RADIUS = 8;
const GLINT_LIGHT_INTENSITY = 0.15;
/** The sparkle sheet's frames, from a dot to a full star. */
const SPARKLE_FRAMES = 6;

/**
 * Lights the night around a sparkle (loot on the ground, a readied backstab's blade) in its tint,
 * swelling and fading with the star as it plays, and dark through the pauses between glints.
 * Returns the remover.
 */
export function glintLight(sparkle: Phaser.GameObjects.Sprite, color: number) {
  const light = { radius: GLINT_LIGHT_RADIUS, color, intensity: 0, position: () => undefined } as {
    radius: number;
    color: number;
    intensity: number;
    position: () => { x: number; y: number } | undefined;
  };
  light.position = () => {
    if (!sparkle.active || !sparkle.visible || sparkle.alpha <= 0) return undefined;
    const frame = Number(sparkle.anims.currentFrame?.index ?? 0) - 1;
    if (frame <= 0) return undefined;
    light.intensity = GLINT_LIGHT_INTENSITY * sparkle.alpha * (frame / SPARKLE_FRAMES);
    const { tx, ty } = sparkle.getWorldTransformMatrix();
    return { x: tx, y: ty };
  };
  return addLight(light);
}
