import Phaser from "phaser";
import { getFuseMs, getSpellArea } from "@/rules/spells";
import type { SpellDefinition } from "@/content";
import { drawPuffArt } from "@/client/scenes/fog-puff-art";
import { toTint } from "./tint";
import { playExplosion } from "./bomb-explosion";
import { findLyingSpell, type LyingSpellView } from "./struck-spells";

const PUFF_KEY = "smoke-puffs";
const SHADOW_KEY = "bomb-shadow";
/** The mist's own puff art, drawn smaller, in a few variants. */
const PUFF_SIZE = 64;
const PUFF_VARIANTS = 4;
/** How many puffs make up the cloud. */
const PUFFS = 7;
/** How long a puff takes to billow out, and how much of its life it spends fading away. */
const BILLOW_MS = 450;
const FADE_SHARE = 0.55;
/**
 * The middle of the bomb's glass ball in its 32px frame, so it spins in place instead of swinging
 * round the frame's middle (its string pulls that up), and how far that middle sits above the
 * ground for the ball's bottom to touch its shadow.
 */
const BALL_ORIGIN = { x: 15 / 32, y: 18 / 32 };
const BOMB_LIFT = 7;
/** A struck bomb tumbles this many turns a second as it flies. */
const FLIGHT_SPIN = 3;

/** Bombs that haven't gone off yet, by view: how to set each off. */
const fuses = new Map<LyingSpellView, (point?: { x: number; y: number }) => void>();
/** Bombs still burning, to be targeted: gone from here once they burst. */
const burning = new Set<LyingSpellView>();

/** Where a bomb's ball is drawn, from its foot: what a click lands on and brackets frame. */
export const BOMB_BOX = { x: 0, y: -BOMB_LIFT, displayWidth: 10, displayHeight: 10 };

/** The bombs in `scene` whose fuse is still burning. */
export function getBurningBombs(scene: Phaser.Scene) {
  return [...burning].filter((view) => view.scene === scene);
}

/** Whether `view` is a bomb whose fuse is still burning. */
export const isBurningBomb = (view: object) => burning.has(view as LyingSpellView);

/**
 * A dropped bomb (a smoke bomb) in `view`: it sits on the ground with a shadow, blinking faster as
 * its fuse burns down, then bursts into a cloud of smoke like the mist's, about as wide as it hits,
 * which billows, rises and thins out. Struck (`struck-spells`), it tumbles as it flies until the
 * server sets it off (`burstFuseBomb`). Nothing for a spell without a fuse. Visual only: the
 * server judges the hits.
 */
export function addFuseBomb(
  view: LyingSpellView,
  spell: SpellDefinition,
  visibleMs: number,
  ageMs = 0,
) {
  const fuseMs = getFuseMs(spell);
  if (!fuseMs) return;
  const { scene } = view;
  makeTextures(scene);
  const shadow = scene.add.image(0, 0, SHADOW_KEY);
  const { icon = "smoke-bomb", cloudTint = "0x8f8b99", explodes } = spell.look.dropped ?? {};
  const bomb = scene.add
    .sprite(0, -BOMB_LIFT, "icons", icon)
    .setOrigin(BALL_ORIGIN.x, BALL_ORIGIN.y);
  view.add([shadow, bomb]);
  /* The view grows with rank for the smoke; the bomb stays its art's own size, pixels whole */
  shadow.setScale(1 / view.scaleX);
  bomb.setScale(1 / view.scaleX);
  bomb.y = -BOMB_LIFT / view.scaleX;
  const area = getSpellArea(spell, 0);
  const radius = area.kind === "circle" ? area.radius : area.halfWidth;
  /* The mist's pale puffs, tinted down to the bomb's cloud */
  const puffs = placePuffs(scene, radius, toTint(cloudTint));
  view.add(puffs.map((puff) => puff.image));
  const smokeMs = Math.max(500, visibleMs - fuseMs);

  const startedAt = scene.time.now - ageMs;
  const age = () => scene.time.now - startedAt;
  let burstAt: number | undefined;
  const burst = (point?: { x: number; y: number }) => {
    view.velocityX = 0;
    view.velocityY = 0;
    if (point) view.setPosition(point.x, point.y);
    if (burstAt !== undefined) return;
    burstAt = age();
    burning.delete(view);
    view.maxVisibleTime = Date.now() - view.spellState.spawnTime + smokeMs;
    shadow.setVisible(false);
    bomb.setVisible(false);
    /* A fire bomb goes up first; its cloud is the soot left behind */
    if (explodes) playExplosion(scene, view, radius * view.scaleX);
  };
  fuses.set(view, burst);
  burning.add(view);

  const tick = (_time: number, delta: number) => {
    const t = age();
    if (burstAt === undefined && t >= fuseMs) burst();
    if (burstAt === undefined) {
      /* Blinks white, quicker and quicker; a struck one tumbles as it flies */
      const period = Phaser.Math.Linear(320, 70, t / fuseMs);
      const lit = t % period < period * 0.35;
      bomb.setTint(0xffffff).setTintMode(lit ? Phaser.TintModes.FILL : Phaser.TintModes.MULTIPLY);
      if (view.velocityX || view.velocityY)
        bomb.rotation += (FLIGHT_SPIN * Math.PI * 2 * (delta || 16)) / 1000;
      return;
    }
    for (const puff of puffs) drawPuff(puff, t - burstAt - puff.delay, smokeMs);
  };
  scene.events.on("update", tick);
  view.once(Phaser.GameObjects.Events.DESTROY, () => {
    scene.events.off("update", tick);
    fuses.delete(view);
    burning.delete(view);
  });
  tick(0, 0);
}

/** The server set a bomb off at `x`, `y`. */
export function burstFuseBomb(scene: Phaser.Scene, at: { spellId: string; x: number; y: number }) {
  const view = findLyingSpell(scene, at.spellId);
  if (view) fuses.get(view)?.({ x: at.x, y: at.y });
}

interface Puff {
  image: Phaser.GameObjects.Image;
  /** Where it billows out to from the bomb, and how big it gets there. */
  x: number;
  y: number;
  scale: number;
  spin: number;
  delay: number;
}

/** The cloud's puffs, spread over a squat oval on the ground, back ones drawn first. */
function placePuffs(scene: Phaser.Scene, radius: number, tint: number): Puff[] {
  const puffs = Array.from({ length: PUFFS }, (_, i) => {
    const angle = (i / (PUFFS - 1)) * Math.PI * 2 + Phaser.Math.FloatBetween(-0.4, 0.4);
    const reach = i === 0 ? 0 : radius * Phaser.Math.FloatBetween(0.3, 0.6);
    const image = scene.add
      .image(0, 0, PUFF_KEY, i % PUFF_VARIANTS)
      .setTint(tint)
      .setRotation(Phaser.Math.FloatBetween(0, Math.PI * 2))
      .setVisible(false);
    return {
      image,
      x: Math.cos(angle) * reach,
      y: Math.sin(angle) * reach * 0.45 - 8,
      scale: ((radius * 1.3) / PUFF_SIZE) * Phaser.Math.FloatBetween(0.8, 1.15),
      spin: Phaser.Math.FloatBetween(-0.4, 0.4),
      delay: i === 0 ? 0 : Phaser.Math.Between(0, 120),
    };
  });
  return puffs.sort((a, b) => a.y - b.y);
}

/** A puff `t` ms into its life of `lifeMs`: it billows out from the bomb, rises, and thins away. */
function drawPuff(puff: Puff, t: number, lifeMs: number) {
  const { image } = puff;
  if (t < 0 || t >= lifeMs) return image.setVisible(false);
  const out = Phaser.Math.Easing.Cubic.Out(Math.min(1, t / BILLOW_MS));
  const fadeFrom = lifeMs * (1 - FADE_SHARE);
  const fade =
    t < fadeFrom ? 1 : 1 - Phaser.Math.Easing.Sine.In((t - fadeFrom) / (lifeMs - fadeFrom));
  const seconds = t / 1000;
  image
    .setVisible(true)
    .setPosition(puff.x * out, puff.y * out - seconds * 6)
    .setScale(puff.scale * (0.35 + 0.65 * out + seconds * 0.12))
    .setAngle(image.angle + puff.spin)
    .setAlpha(Math.min(1, t / 120) * fade);
}

/** The bomb's pixel shadow, and the mist's puff art for the smoke, drawn once. */
function makeTextures(scene: Phaser.Scene) {
  if (!scene.textures.exists(SHADOW_KEY)) {
    const shadow = scene.textures.createCanvas(SHADOW_KEY, 16, 4);
    const ctx = shadow?.getContext();
    if (shadow && ctx) {
      ctx.fillStyle = "rgba(0, 0, 0, 0.35)";
      ctx.fillRect(3, 0, 10, 1);
      ctx.fillRect(0, 1, 16, 2);
      ctx.fillRect(3, 3, 10, 1);
      shadow.refresh();
    }
  }
  if (scene.textures.exists(PUFF_KEY)) return;
  const texture = scene.textures.createCanvas(PUFF_KEY, PUFF_SIZE * PUFF_VARIANTS, PUFF_SIZE);
  const ctx = texture?.getContext();
  if (!texture || !ctx) return;
  for (let variant = 0; variant < PUFF_VARIANTS; variant++) {
    const pixels = ctx.createImageData(PUFF_SIZE, PUFF_SIZE);
    pixels.data.set(drawPuffArt(PUFF_SIZE, variant * 23 + 3));
    ctx.putImageData(pixels, variant * PUFF_SIZE, 0);
    texture.add(variant, 0, variant * PUFF_SIZE, 0, PUFF_SIZE, PUFF_SIZE);
  }
  texture.setFilter(Phaser.Textures.FilterMode.LINEAR);
  texture.refresh();
}
