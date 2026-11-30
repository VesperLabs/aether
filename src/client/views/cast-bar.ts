import Phaser from "phaser";
import { resourceHex } from "@/ui/kit/resource-colors";
import { getCharge, getChargeTime, getNextAttackCount } from "@/rules/combat";
import { GAUGE_COLORS, bandLine, drawFrame, frameLine, gaugeResolution } from "./gauge-chrome";
import type { Player } from "./player";

/** Weapon attacks (windups and the hero's charge) fill in charge yellow, spells (lunges too) in mana blue. */
const FILL_COLORS = {
  attack: resourceHex("charge"),
  cast: resourceHex("mp"),
};
let nextTextureId = 0;
/** A spent charge flashes white this long, ms, then drains. */
const SPEND_FLASH_MS = 70;
/** How long a spent charge takes to drain to empty, ms. */
const SPEND_DRAIN_MS = 160;

/**
 * A thin bar under the hp bar that fills while a fighting NPC winds up or a player casts, shown
 * only then. Framed like it, and drawn like
 * the hp bar, one texture pixel per screen pixel.
 */
export class CastBar extends Phaser.GameObjects.Image {
  /** How far the owner's current windup is. */
  windup: { progress: number; kind: keyof typeof FILL_COLORS } = { progress: 0, kind: "attack" };
  /** 0 to 1: how white the fill is drawn, while a spent charge flashes. */
  flash = 0;
  /** A spent charge draining away: when it was let go and how full it was. */
  spend?: { at: number; from: number };
  /** Fills the bar over the windup. */
  tween?: Phaser.Tweens.Tween;
  declare canvas: Phaser.Textures.CanvasTexture;
  /** What the canvas last drew, so it only redraws when that changes. */
  declare drawn: string;
  declare barWidth: number;
  declare barHeight: number;
  /** The hp bar's bottom left corner, which it hangs from. */
  declare anchorX: number;
  declare anchorY: number;
  /**
   * Hangs under an hp bar `width` wide whose bottom left is at (x, y) in its owner's rig, `height`
   * world pixels tall. As wide, it shares the hp bar's bottom cream band, so the two read as one
   * gauge and their fills start and end together.
   */
  constructor(scene: Phaser.Scene, x: number, y: number, width: number, height: number) {
    const key = `cast-bar-${nextTextureId++}`;
    const canvas = scene.textures.createCanvas(key, 1, 1);
    super(scene, x, y, key);
    this.setOrigin(0, 0);
    this.anchorX = x;
    this.anchorY = y;
    this.barWidth = width;
    this.barHeight = height;
    if (canvas) {
      canvas.setFilter(Phaser.Textures.FilterMode.NEAREST);
      this.canvas = canvas;
    }
  }
  /** Whether a windup is filling it now. */
  get isFilling() {
    return this.windup.progress > 0;
  }
  /** Draws the bar at the current windup, or hides it when `show` is false. */
  draw(show: boolean) {
    this.setVisible(show);
    if (!show || !this.canvas || !this.scene) return;
    const { progress, kind } = this.windup;
    const resolution = gaugeResolution(this.scene);
    const { flash } = this;
    const state = `${resolution}-${kind}-${progress}-${flash}`;
    if (state === this.drawn) return;
    this.drawn = state;
    /*
     * A whole framed bar with its top outline cut off, tucked up so its top cream band lies over
     * the hp bar's bottom one: one shared band between the two fills, the outline only outside.
     */
    const line = frameLine(resolution);
    const full = this.barHeight * resolution;
    const width = this.barWidth * resolution;
    const height = full - line;
    this.setPosition(this.anchorX, this.anchorY - (line + bandLine(resolution)) / resolution);
    if (this.canvas.width !== width || this.canvas.height !== height) {
      this.canvas.setSize(width, height);
      this.setSize(width, height).updateDisplayOrigin();
    }
    this.setScale(1 / resolution);
    const ctx = this.canvas.getContext();
    ctx.clearRect(0, 0, width, height);
    ctx.save();
    ctx.translate(0, -line);
    const inset = drawFrame(ctx, width, full, resolution);
    const inner = width - inset * 2;
    ctx.fillStyle = GAUGE_COLORS.track;
    ctx.fillRect(inset, inset, inner, full - inset * 2);
    const fillWidth = Math.round(inner * Math.min(1, progress));
    ctx.fillStyle = FILL_COLORS[kind];
    ctx.fillRect(inset, inset, fillWidth, full - inset * 2);
    if (flash > 0) {
      ctx.globalAlpha = flash;
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(inset, inset, fillWidth, full - inset * 2);
      ctx.globalAlpha = 1;
    }
    ctx.restore();
    this.canvas.refresh();
  }
  destroy(fromScene?: boolean) {
    const { canvas } = this;
    this.tween?.stop();
    super.destroy(fromScene);
    canvas?.destroy();
  }
}

/**
 * Fills a character's cast bar over its windup, full the moment it lands, then hides it. One that
 * `holdsFull` (a charged spell) stays full until `releaseCastBar` lets it go.
 */
export function playCastBar(
  attacker: Player,
  windupMs: number,
  kind: "attack" | "cast",
  holdsFull = false,
) {
  const { scene, castBar } = attacker;
  if (!scene || !castBar) return;
  castBar.windup = { progress: 0, kind };
  castBar.tween?.stop();
  castBar.tween = scene.tweens.addCounter({
    from: 0,
    to: 1,
    duration: windupMs,
    onUpdate: (tween) => {
      if (attacker.state?.isDead) return tween.complete();
      /* Never exactly 0 while filling, so the bar shows from the first frame */
      castBar.windup.progress = Math.max(0.001, tween.getValue() ?? 0);
    },
    /* The windup is done: it lands, spending the bar */
    onComplete: () => {
      if (!holdsFull) releaseCastBar(attacker);
    },
  });
  castBar.windup.progress = 0.001;
}

/**
 * Lets go of what the bar holds: a charge released, a windup or cast landed. It flashes white,
 * then drains to empty from where it was (see `stepCastBar`).
 */
export function releaseCastBar(character: Player, now = Date.now()) {
  const { castBar } = character;
  if (!castBar?.isFilling || castBar.spend) return;
  castBar.tween?.stop();
  castBar.spend = { at: now, from: castBar.windup.progress };
}

/** Every frame, for every character: drains a released bar. Empty, it hangs a moment, then fades. */
export function stepCastBar(castBar: CastBar, now: number) {
  if (!castBar.spend) return;
  const { at, from } = castBar.spend;
  const ms = now - at;
  if (ms >= SPEND_FLASH_MS + SPEND_DRAIN_MS) {
    castBar.spend = undefined;
    castBar.flash = 0;
    castBar.windup.progress = 0;
    return;
  }
  const drained = Math.max(0, ms - SPEND_FLASH_MS) / SPEND_DRAIN_MS;
  castBar.flash = 1 - ms / (SPEND_FLASH_MS + SPEND_DRAIN_MS);
  /* Never exactly 0 while draining, so the bar stays shown until it's empty */
  castBar.windup.progress = Math.max(0.001, from * (1 - Phaser.Math.Easing.Quadratic.In(drained)));
}

/** The hero's held attack fills its cast bar as it charges, unless a cast is filling it. */
export function showCharge(hero: Player, now: number) {
  const { castBar, state } = hero;
  if (castBar.tween?.isPlaying() || hero.isCasting) return;
  const isCharging = state.chargeStartedAt !== undefined && !state.isDead;
  if (!isCharging) {
    /* Let go: the charge is spent */
    if (castBar.windup.kind === "attack") releaseCastBar(hero, now);
    return;
  }
  /* A fresh press cuts a draining spend short */
  castBar.spend = undefined;
  castBar.flash = 0;
  const count = getNextAttackCount(state.lastAttackCount, hero);
  const chargeTime = getChargeTime((count === 2 && hero.offHandStats) || hero.stats);
  /* Never exactly 0 while held, so the bar shows from the first frame */
  const progress = Math.max(0.001, getCharge(state.chargeStartedAt, now, chargeTime));
  castBar.windup = { progress, kind: "attack" };
}

/** Empties and hides a character's cast bar when its windup is called off. */
export function stopCastBar(attacker: Player) {
  const { castBar } = attacker;
  if (!castBar) return;
  castBar.tween?.stop();
  castBar.spend = undefined;
  castBar.flash = 0;
  castBar.windup.progress = 0;
}
