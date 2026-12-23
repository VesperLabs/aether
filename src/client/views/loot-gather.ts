import type { LootItem } from "./loot-item";
import type { Gatherer } from "./coin-pile-gather";

/** How long the item takes to reach the grabber, and how high it hops off the ground first. */
const FLY_MS = 300;
const HOP_PX = 12;

/**
 * An item someone else picked up: it hops off the ground and flies into them, chasing them if
 * they move, then is gone. (Your own pickups fly into your bag on the HUD instead.) Visual only.
 */
export function flyLootTo(loot: LootItem, gatherer: Gatherer) {
  const { scene } = loot;
  const startX = loot.x;
  const startY = loot.y;
  let lastX = gatherer.x;
  let lastY = gatherer.y + gatherer.bodyCenterY;
  loot.lootShadow?.setVisible(false);
  loot.revealItem();
  loot.setDepth(Math.max(loot.depth, gatherer.depth) + 1);
  scene.tweens.addCounter({
    from: 0,
    to: 1,
    duration: FLY_MS,
    ease: "Quad.easeIn",
    onUpdate: (tween) => {
      if (gatherer.active !== false) {
        lastX = gatherer.x;
        lastY = gatherer.y + gatherer.bodyCenterY;
      }
      const t = tween.getValue() ?? 0;
      /* Whole pixels, so it stays crisp: a hop up, then straight in */
      loot.x = Math.round(startX + (lastX - startX) * t);
      loot.y = Math.round(startY + (lastY - startY) * t - HOP_PX * 4 * t * (1 - t));
    },
    onComplete: () => loot.destroy(),
  });
}
