import type Phaser from "phaser";
import { elementalArrow, shotElements } from "./shot-element";
import { fadeShot, type Landing } from "./parked-shot";

/** How long an arrow stays stuck in whoever it hit, ms, before it fades. */
const STUCK_MS = 700;
/** An arrow that stopped on someone, as its flight ended: an elemental bow's shows its element. */
interface StoppedShot {
  scale: number;
  spell: Phaser.GameObjects.Sprite;
  caster: Parameters<typeof shotElements>[0]["caster"];
  action: string;
}

/** A still copy of the flying arrow: an elemental bow's keeps burning (or dripping, or crackling). */
function copyArrow(scene: Phaser.Scene, arrow: StoppedShot) {
  const sprite = arrow.spell;
  const elements = shotElements(arrow);
  return (
    elements.length > 0
      ? elementalArrow(scene, sprite, elements)
      : scene.add
          .image(0, 0, sprite.texture.key, sprite.frame.name)
          .setFlip(sprite.flipX, sprite.flipY)
          .setTint(sprite.tintTopLeft)
  )
    .setRotation(sprite.rotation)
    .setScale(arrow.scale * sprite.scaleX, arrow.scale * sprite.scaleY);
}

/** An arrow lands by sticking in them where the server says, moving with them, then fading. */
export const arrowLanding = (scene: Phaser.Scene, arrow: StoppedShot): Landing => ({
  copy: copyArrow(scene, arrow),
  onHit: (copy) => fadeShot(copy, STUCK_MS),
});
