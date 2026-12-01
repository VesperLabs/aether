import Phaser from "phaser";
import { PILE_GROUND_Y, PILE_SIZE, SINGLE_COIN, landingOrder, landingSpot } from "./coin-pile";
import {
  ARC_PX,
  COIN_SHADOW,
  HOP_MS,
  SHADOW_DEPTH,
  coinTexture,
  leaveTime,
  type CoinPileArt,
} from "./coin-pile-pop";
import { shadowTexture } from "./shadow";

/** Who the coins fly to: followed as they move, so the coins never miss. */
export interface Gatherer {
  x: number;
  y: number;
  bodyCenterY: number;
  depth: number;
  active?: boolean;
}

/**
 * A gold pile picked up: the spill played backwards. Coins leave in the reverse of the order
 * they landed (the loose ones, then the heap from the top layer down), trickling at first and
 * then in a rush, each on its own arc with its shadow under it, into the grabber's body. They
 * chase the grabber if they move. Visual only.
 */
export function gatherCoinsTo(pile: CoinPileArt, gatherer: Gatherer) {
  const { scene } = pile;
  pile.gathering = true;
  /* Only the coins that have landed: any still spilling in just vanish */
  const order = landingOrder(pile.stacks)
    .filter(({ stack, layer }) => layer <= pile.heights[stack])
    .reverse();
  if (order.length === 0) return pile.destroy();
  const texture = coinTexture(scene);
  const shadowKey = shadowTexture(scene, COIN_SHADOW);
  const count = order.length;
  /* The spill's timing, backwards: when the last coin left there, the first leaves here */
  const last = leaveTime(count - 1, count);
  /* Where the grabber was last seen, if they leave the scene mid-pickup */
  const target = { x: gatherer.x, y: gatherer.y };
  let arrived = 0;

  order.forEach(({ stack, layer }, i) => {
    const stackData = pile.stacks[stack];
    const spot = landingSpot(stackData, layer);
    /* Coins are placed by their middle */
    const startX = pile.x - PILE_SIZE / 2 + spot.x + 4;
    const startY = pile.y - PILE_GROUND_Y + spot.y + SINGLE_COIN.length / 2;
    const groundStart = pile.y + stackData.y;
    const arc = Phaser.Math.Between(...ARC_PX) + (stackData.loose ? 6 : 0);
    let coin: Phaser.GameObjects.Image | undefined;
    let shadow: Phaser.GameObjects.Image | undefined;
    scene.tweens.addCounter({
      from: 0,
      to: 1,
      delay: Math.max(0, last - leaveTime(count - 1 - i, count)),
      duration: Phaser.Math.Between(...HOP_MS),
      onStart: () => {
        pile.heights[stack] = Math.min(pile.heights[stack], layer - 1);
        pile.draw();
        coin = scene.add.image(startX, startY, texture).setDepth(pile.coinDepth(stack));
        shadow = scene.add.image(startX, groundStart, shadowKey).setDepth(SHADOW_DEPTH);
      },
      onUpdate: (tween) => {
        if (!coin || !shadow) return;
        if (gatherer.active !== false) {
          target.x = gatherer.x;
          target.y = gatherer.y;
        }
        const t = tween.getValue() ?? 0;
        const endX = target.x;
        const endY = target.y + gatherer.bodyCenterY;
        const lift = arc * 4 * t * (1 - t);
        /* Whole pixels, so it stays crisp */
        coin.x = Math.round(startX + (endX - startX) * t);
        coin.y = Math.round(startY + (endY - startY) * t - lift);
        /* Leaving, it sorts with its own row until it's up and away, then over everything */
        coin.setDepth(
          tween.progress < 0.5
            ? pile.coinDepth(stack)
            : Math.max(pile.frontDepth, gatherer.depth) + 1,
        );
        shadow.x = coin.x;
        shadow.y = Math.round(groundStart + (target.y - groundStart) * t);
        /* Fainter the higher it flies */
        shadow.setAlpha(1 - (0.6 * lift) / arc);
      },
      onComplete: () => {
        coin?.destroy();
        shadow?.destroy();
        arrived++;
        if (arrived === count) pile.destroy();
      },
    });
  });
}
