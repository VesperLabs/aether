import Phaser from "phaser";
import { GROUND_MARKS_DEPTH } from "@/client/scenes/world-depths";
import {
  COIN_PALETTE,
  PILE_GROUND_Y,
  PILE_SIZE,
  SINGLE_COIN,
  coinsForGold,
  landingOrder,
  landingSpot,
  layoutPile,
  pileRows,
  renderPile,
  seedFrom,
} from "./coin-pile";
import type { CoinStack } from "./coin-pile";
import { startGlints } from "./coin-pile-glint";
import { FLASH_MS } from "./death-flash";
import { shadowTexture } from "./shadow";

const COIN_TEXTURE = "coin-single";
const COIN_W = 8;
const COIN_H = SINGLE_COIN.length;
/** Shadows on the ground: over footprints, under everything standing. */
export const SHADOW_DEPTH = GROUND_MARKS_DEPTH + 0.25;
const SHADOW_OPACITY = 0.15;
/** The little shadow under a coin in the air. */
export const COIN_SHADOW = { width: 6, height: 3, below: 0, opacity: SHADOW_OPACITY };

/** How long a coin is in the air, and how high it arcs; each coin rolls its own. */
export const HOP_MS = [300, 440] as const;
export const ARC_PX = [10, 26] as const;
/** Coins pour out over this long at most, fast at first and trickling at the end. */
const MAX_SPILL_MS = 700;
const COIN_GAP_MS = 30;
/** Coins leave from around the body's middle, not one point. */
const START_JITTER_PX = 3;
/** A loose coin bounces once as it spills off. */
const BOUNCE_PX = 3;
const BOUNCE_MS = 140;

/** Paints a pile grid (one palette letter per pixel) onto a canvas texture. */
function paint(texture: Phaser.Textures.CanvasTexture, grid: string[], width: number) {
  const height = grid.length / width;
  const image = texture.context.createImageData(width, height);
  for (let i = 0; i < grid.length; i++) {
    const colour = COIN_PALETTE[grid[i]];
    if (colour === undefined) continue;
    image.data[i * 4] = colour >> 16;
    image.data[i * 4 + 1] = (colour >> 8) & 0xff;
    image.data[i * 4 + 2] = colour & 0xff;
    image.data[i * 4 + 3] = 255;
  }
  texture.context.putImageData(image, 0, 0);
  texture.refresh();
}

/** The flat single coin that flies, made once per game. */
export function coinTexture(scene: Phaser.Scene) {
  if (!scene.textures.exists(COIN_TEXTURE)) {
    const texture = scene.textures.createCanvas(COIN_TEXTURE, COIN_W, COIN_H);
    if (texture) paint(texture, SINGLE_COIN.join("").split(""), COIN_W);
  }
  return COIN_TEXTURE;
}

/** A shadow on the ground for some of the pile's stacks, fading in as their coins land. */
interface PileShadow {
  image: Phaser.GameObjects.Image;
  stacks: number[];
  coins: number;
}

/**
 * A gold drop's pile, drawn as one image per row of stacks. Each row sorts on its own base,
 * the way feet do (`100 + y`), so a player can stand inside the pile: behind its front stacks
 * and in front of its back ones. Each row has a texture of its own, redrawn at most once a
 * frame however many coins land in it. A soft shadow lies under the heap and each loose coin.
 */
export class CoinPileArt {
  readonly stacks: CoinStack[];
  /** Coins on each stack right now: they rise as coins land and fall as they're picked up. */
  heights: number[];
  /** Picked up: coins still spilling in vanish instead of landing. */
  gathering = false;
  private rows: {
    baseY: number;
    key: string;
    texture: Phaser.Textures.CanvasTexture;
    image: Phaser.GameObjects.Image;
  }[] = [];
  private shadows: PileShadow[] = [];
  private drawQueued = false;
  private stopGlints: () => void;

  constructor(
    readonly scene: Phaser.Scene,
    lootId: string,
    gold: number,
    readonly x: number,
    readonly y: number,
  ) {
    this.stacks = layoutPile(coinsForGold(gold), seedFrom(lootId));
    this.heights = this.stacks.map((s) => s.n);
    const bases = [...new Set(this.stacks.map((s) => s.y))];
    for (const baseY of bases) {
      const key = `coin-pile-${lootId}-${baseY}`;
      if (scene.textures.exists(key)) scene.textures.remove(key);
      const texture = scene.textures.createCanvas(key, PILE_SIZE, PILE_SIZE);
      if (!texture) continue;
      const image = scene.add
        .image(x - PILE_SIZE / 2, y - PILE_GROUND_Y, key)
        .setOrigin(0, 0)
        /* Sorted like feet are, by the lowest point on the ground: the bottom of its base pixel */
        .setDepth(rowDepth(y, baseY));
      this.rows.push({ baseY, key, texture, image });
    }
    this.addShadows();
    this.draw();
    this.stopGlints = startGlints(this);
  }

  /** One oval under the heap, sized to its footprint, and one under each loose coin. */
  private addShadows() {
    const heap = this.stacks.map((s, i) => ({ s, i })).filter(({ s }) => !s.loose);
    const groups = [heap, ...this.stacks.flatMap((s, i) => (s.loose ? [[{ s, i }]] : []))];
    for (const group of groups) {
      if (group.length === 0) continue;
      const xs = group.map(({ s }) => s.x);
      const ys = group.map(({ s }) => s.y);
      const width = Math.max(...xs) - Math.min(...xs) + COIN_W + 4;
      const height = Math.max(4, Math.max(...ys) - Math.min(...ys) + 5);
      const key = shadowTexture(this.scene, { width, height, below: 0, opacity: SHADOW_OPACITY });
      const image = this.scene.add
        .image(
          this.x + Math.round((Math.min(...xs) + Math.max(...xs)) / 2),
          this.y + Math.round((Math.min(...ys) + Math.max(...ys)) / 2) - 1,
          key,
        )
        .setDepth(SHADOW_DEPTH);
      const stacks = group.map(({ i }) => i);
      const coins = group.reduce((sum, { s }) => sum + s.n, 0);
      this.shadows.push({ image, stacks, coins });
    }
  }

  /** Redraws the pile from `heights` before the next frame, once however often it's asked. */
  draw() {
    if (this.drawQueued) return;
    this.drawQueued = true;
    this.scene.events.once("postupdate", () => {
      this.drawQueued = false;
      this.drawNow();
    });
  }

  private drawNow() {
    if (this.rows.length === 0) return;
    for (const row of pileRows(this.stacks, renderPile(this.stacks, this.heights))) {
      const target = this.rows.find((r) => r.baseY === row.baseY);
      if (target) paint(target.texture, row.pixels, PILE_SIZE);
    }
    this.fadeShadows();
  }

  /** Each shadow as dark as its coins are there, and as the pile is faded. */
  private fadeShadows() {
    for (const shadow of this.shadows) {
      const landed = shadow.stacks.reduce((sum, i) => sum + this.heights[i], 0);
      shadow.image.setAlpha(Math.min(1, (landed / shadow.coins) * 1.5));
    }
  }

  /** The depth of a coin on this stack: just over its own row, so stacks in front still cover it. */
  coinDepth(stack: number) {
    return rowDepth(this.y, this.stacks[stack].y) + 0.5;
  }

  /** The depth just over the pile's front row. */
  get frontDepth() {
    return rowDepth(this.y, Math.max(0, ...this.rows.map((r) => r.baseY))) + 1;
  }

  destroy() {
    this.stopGlints();
    for (const { key, image } of this.rows) {
      image.destroy();
      if (this.scene.textures?.exists(key)) this.scene.textures.remove(key);
    }
    for (const { image } of this.shadows) image.destroy();
    this.rows = [];
    this.shadows = [];
  }
}

/**
 * A row's depth. Characters sort by the bottom of their shadow (`100 + y + shadow bottom`), the
 * lowest point they touch the ground; a row sorts by the bottom edge of its lowest pixel.
 */
function rowDepth(pileY: number, baseY: number) {
  return 100 + pileY + baseY + 1;
}

/** When the `i`th of `count` coins leaves: a burst at first that trickles off, a little uneven. */
export function leaveTime(i: number, count: number) {
  const spill = Math.min(MAX_SPILL_MS, count * COIN_GAP_MS);
  const jitter = (Math.random() - 0.5) * (spill / count) * 0.8;
  return Math.max(0, spill * (i / count) ** 1.4 + jitter);
}

/**
 * Gold spilling out of a dying mob: after its death flash, the coins pour out, a burst that
 * trickles off. Each takes its own arc and speed from around the body's middle, with
 * its shadow sliding along the ground under it, and lands in its place in the pile. Coins land
 * a layer at a time from the middle out, so the heap rises as a whole; the loose ones spill
 * off last with a bounce. Visual only.
 */
export function spillCoinsFrom(
  pile: CoinPileArt,
  source: { x: number; y: number; bodyCenterY: number; depth: number },
  delay = FLASH_MS,
) {
  const { scene } = pile;
  const order = landingOrder(pile.stacks);
  pile.heights = pile.stacks.map(() => 0);
  pile.draw();
  const texture = coinTexture(scene);
  const shadowKey = shadowTexture(scene, COIN_SHADOW);
  /* The pile's top-left in the world */
  const left = pile.x - PILE_SIZE / 2;
  const top = pile.y - PILE_GROUND_Y;

  order.forEach(({ stack, layer }, i) => {
    const stackData = pile.stacks[stack];
    const spot = landingSpot(stackData, layer);
    /* Coins are placed by their middle */
    const endX = left + spot.x + COIN_W / 2;
    const endY = top + spot.y + COIN_H / 2;
    const jitterX = Phaser.Math.Between(-START_JITTER_PX, START_JITTER_PX);
    const jitterY = Phaser.Math.Between(-2, 2);
    /* Where the source is when this coin leaves, so coins keep coming out of a walking player */
    let startX = 0;
    let startY = 0;
    let groundStart = 0;
    let depth = 0;
    const groundEnd = pile.y + stackData.y;
    const arc = Phaser.Math.Between(...ARC_PX) + (stackData.loose ? 6 : 0);
    let coin: Phaser.GameObjects.Image | undefined;
    let shadow: Phaser.GameObjects.Image | undefined;
    scene.tweens.addCounter({
      from: 0,
      to: 1,
      delay: delay + leaveTime(i, order.length),
      duration: Phaser.Math.Between(...HOP_MS),
      onStart: () => {
        startX = Math.round(source.x + jitterX);
        startY = Math.round(source.y + source.bodyCenterY + jitterY);
        groundStart = source.y;
        depth = Math.max(pile.frontDepth, source.depth) + 1;
        coin = scene.add.image(startX, startY, texture).setDepth(depth);
        shadow = scene.add.image(startX, groundStart, shadowKey).setDepth(SHADOW_DEPTH);
      },
      onUpdate: (tween) => {
        if (!coin || !shadow) return;
        const t = tween.getValue() ?? 0;
        const lift = arc * 4 * t * (1 - t);
        /* Whole pixels, so it stays crisp */
        coin.x = Math.round(startX + (endX - startX) * t);
        coin.y = Math.round(startY + (endY - startY) * t - lift);
        /* Coming down, it sorts with its own row, so it settles in behind the stacks in front
           of it rather than snapping behind them as it joins */
        coin.setDepth(tween.progress > 0.5 ? pile.coinDepth(stack) : depth);
        shadow.x = coin.x;
        shadow.y = Math.round(groundStart + (groundEnd - groundStart) * t);
        /* Fainter the higher it flies */
        shadow.setAlpha(1 - (0.6 * lift) / arc);
      },
      onComplete: () => {
        shadow?.destroy();
        const land = () => {
          coin?.destroy();
          if (pile.gathering) return;
          pile.heights[stack] = Math.max(pile.heights[stack], layer);
          pile.draw();
        };
        if (!stackData.loose || !coin) return land();
        scene.tweens.add({
          targets: coin,
          y: endY - BOUNCE_PX,
          duration: BOUNCE_MS / 2,
          yoyo: true,
          ease: "Quad.easeOut",
          onComplete: land,
        });
      },
    });
  });
}
