import Phaser from "phaser";
import { landingSpot, PILE_GROUND_Y, PILE_SIZE } from "./coin-pile";
import type { CoinPileArt } from "./coin-pile-pop";
import { bakePixelTexture } from "./pixel-texture";

const GLINT_TEXTURE = "coin-glint";
const PALE_GOLD = 0xfff1a8;
/** How long one glint flashes. */
const GLINT_MS = 320;
/** The wait between glints, shorter for bigger piles. */
const GAP_MS = [1200, 3200] as const;

/** A 5x5 four-pointed star: pale gold arms round a white middle. */
function glintTexture(scene: Phaser.Scene) {
  return bakePixelTexture(scene, GLINT_TEXTURE, 5, 5, (g) => {
    g.fillStyle(PALE_GOLD).fillRect(2, 0, 1, 5).fillRect(0, 2, 5, 1);
    g.fillStyle(0xffffff).fillRect(2, 1, 1, 3).fillRect(1, 2, 3, 1);
  });
}

/** The wait before the next glint: a pile of many stacks glints more often. */
function nextGap(stacks: number) {
  const busy = Math.min(1, stacks / 20);
  return Phaser.Math.Between(...GAP_MS) * (1 - 0.5 * busy);
}

/**
 * Now and then a star flashes on the top face of one of the pile's coins, so gold catches the
 * eye on the ground. One at a time, never while it's picked up. Returns a stop.
 */
export function startGlints(pile: CoinPileArt) {
  const { scene } = pile;
  const key = glintTexture(scene);
  let timer: Phaser.Time.TimerEvent | undefined;
  let glint: Phaser.GameObjects.Image | undefined;

  const flash = () => {
    const standing = pile.heights.flatMap((h, i) => (h > 0 ? [i] : []));
    if (!pile.gathering && standing.length > 0) {
      const stack = Phaser.Utils.Array.GetRandom(standing);
      const spot = landingSpot(pile.stacks[stack], pile.heights[stack]);
      /* Somewhere on the coin's top face: rows 1-2, columns 2-5 of the coin */
      const x = pile.x - PILE_SIZE / 2 + spot.x + Phaser.Math.Between(2, 5);
      const y = pile.y - PILE_GROUND_Y + spot.y + Phaser.Math.Between(1, 2);
      glint?.destroy();
      const image = scene.add
        .image(x, y, key)
        .setDepth(pile.coinDepth(stack))
        .setScale(0.2)
        .setAlpha(0);
      glint = image;
      scene.tweens.add({
        targets: image,
        scale: 1,
        alpha: 1,
        duration: GLINT_MS / 2,
        yoyo: true,
        ease: "Quad.easeOut",
        onComplete: () => {
          image.destroy();
          if (glint === image) glint = undefined;
        },
      });
    }
    timer = scene.time.delayedCall(nextGap(pile.stacks.length), flash);
  };
  timer = scene.time.delayedCall(nextGap(pile.stacks.length), flash);

  return () => {
    timer?.remove();
    glint?.destroy();
  };
}
