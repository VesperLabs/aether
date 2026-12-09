import type Phaser from "phaser";
import { elementalArrow, shotElements } from "./shot-element";
import { fadeShot, type Landing } from "./parked-shot";

/** How long an arrow stays stuck in whoever it hit, ms, before it fades. */
const STUCK_MS = 700;
/** How long one stuck in a bomb stays, ms: the bomb's moment, not the arrow's. */
const BOMB_STUCK_MS = 200;
/** How far from a struck bomb's middle an arrow stuck in it sits, px. */
const BOMB_STICK_REACH = 5;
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

/**
 * Sticks a still copy of `arrow` in `target` (a bomb it struck), where it reached it, moving with
 * it until it fades or `target` is gone.
 */
export function stickArrowIn(
  scene: Phaser.Scene,
  arrow: StoppedShot & { x: number; y: number },
  target: Phaser.GameObjects.Container,
) {
  const copy = copyArrow(scene, arrow);
  /* It may have flown on past it here before the server's word came: it sits on it, not beside */
  const away = { x: arrow.x - target.x, y: arrow.y - target.y };
  const pull = Math.min(1, BOMB_STICK_REACH / (Math.hypot(away.x, away.y) || 1));
  const offset = { x: away.x * pull, y: away.y * pull };
  const follow = () => {
    if (!target.active) return copy.destroy();
    copy.setPosition(target.x + offset.x, target.y + offset.y).setDepth(target.depth + 1);
  };
  follow();
  scene.events.on("postupdate", follow);
  copy.once("destroy", () => scene.events.off("postupdate", follow));
  fadeShot(copy, BOMB_STUCK_MS);
}
