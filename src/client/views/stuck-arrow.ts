import Phaser from "phaser";
import { getOneWayLatency } from "@/client/net/latency";
import type { Player } from "./player";
import { elementalArrow, shotElements } from "./shot-element";

/** How long an arrow stays stuck in whoever it stopped in, ms, then how long it takes to fade. */
const STUCK_MS = 700;
const FADE_MS = 300;
/** How far from their middle, as a share of their body's size, an arrow may stick: on them, not beside. */
const STICK_REACH = 0.6;
/** How long past a round trip the server has to say the arrow hit before it's pulled out, ms. */
const CONFIRM_SLACK_MS = 300;
/** How long the server's word on a hit waits for an arrow that hasn't reached them here yet, ms. */
const VERDICT_KEEP_MS = 600;

/** Hits the server called before this screen's arrow got there: a late stick takes its word. */
const verdicts: { victim: Player; caster: Player; landed: boolean; at: number }[] = [];

/** The oldest fresh verdict on `caster` hitting `victim`, taken off the list. */
function takeVerdict(victim: Player, caster: Player) {
  const now = Date.now();
  for (let i = verdicts.length - 1; i >= 0; i--) {
    if (now - verdicts[i].at > VERDICT_KEEP_MS) verdicts.splice(i, 1);
  }
  const at = verdicts.findIndex((v) => v.victim === victim && v.caster === caster);
  return at >= 0 ? verdicts.splice(at, 1)[0] : undefined;
}

/** Arrows stuck on what this screen saw, waiting for the server to say they really hit. */
const unconfirmed: {
  victim: Player;
  caster: Player;
  stuck: Phaser.GameObjects.GameObject;
  timer: Phaser.Time.TimerEvent;
}[] = [];

/** Pulls an arrow out early: the server says it missed, or never said it hit. */
function pullOut(entry: (typeof unconfirmed)[number]) {
  const at = unconfirmed.indexOf(entry);
  if (at >= 0) unconfirmed.splice(at, 1);
  entry.timer.remove();
  entry.stuck.scene?.tweens.killTweensOf(entry.stuck);
  entry.stuck.destroy();
}

/**
 * The server's word on a hit from `caster` on `victim`: the oldest arrow stuck there for it stays
 * if it landed, and is pulled out if it was dodged or blocked. Without one yet, it's kept a moment
 * for the arrow still on its way.
 */
export function confirmStuckArrow(
  victim: Player | undefined,
  caster: Player | undefined,
  landed: boolean,
) {
  const entry = unconfirmed.find((e) => e.victim === victim && e.caster === caster);
  if (!entry) {
    /* The arrow may not have reached them on this screen yet */
    if (victim && caster) verdicts.push({ victim, caster, landed, at: Date.now() });
    return;
  }
  if (landed) {
    unconfirmed.splice(unconfirmed.indexOf(entry), 1);
    entry.timer.remove();
  } else pullOut(entry);
}

/**
 * An arrow that stopped in someone stays stuck in them a moment, moving with them, then fades.
 * It touched the edge of their hit box, which can lie well outside what's drawn on a small body,
 * so it sticks no further from their middle than their size allows, on the side it came in.
 * Gone with them if they go first.
 */
export function stickArrow(
  victim: Player,
  arrow: {
    x: number;
    y: number;
    scale: number;
    spell: Phaser.GameObjects.Sprite;
    caster: Player;
    action: string;
  },
) {
  const { scene } = victim;
  /* The server already said this one was dodged or blocked: it doesn't stick at all */
  const verdict = takeVerdict(victim, arrow.caster);
  if (verdict && !verdict.landed) return;
  const sprite = arrow.spell;
  const away = { x: arrow.x - victim.x, y: arrow.y - (victim.y + victim.bodyCenterY) };
  const distance = Math.hypot(away.x, away.y);
  const reach = victim.bodySize * STICK_REACH;
  const pull = distance > reach ? reach / distance : 1;
  const offset = { x: away.x * pull, y: victim.bodyCenterY + away.y * pull };
  /* An elemental bow's arrow keeps burning (or dripping, or crackling) where it sticks */
  const elements = shotElements(arrow);
  const stuck = (
    elements.length > 0
      ? elementalArrow(scene, sprite, elements)
      : scene.add
          .image(0, 0, sprite.texture.key, sprite.frame.name)
          .setFlip(sprite.flipX, sprite.flipY)
          .setTint(sprite.tintTopLeft)
  )
    .setRotation(sprite.rotation)
    .setScale(arrow.scale * sprite.scaleX, arrow.scale * sprite.scaleY);
  /* Stuck at once, so it doesn't wait a round trip; pulled out if the server never says it hit */
  if (!verdict) {
    const entry = {
      victim,
      caster: arrow.caster,
      stuck,
      timer: scene.time.delayedCall(getOneWayLatency() * 2 + CONFIRM_SLACK_MS, () =>
        pullOut(entry),
      ),
    };
    unconfirmed.push(entry);
    stuck.once(Phaser.GameObjects.Events.DESTROY, () => {
      const at = unconfirmed.indexOf(entry);
      if (at >= 0) unconfirmed.splice(at, 1);
      entry.timer.remove();
    });
  }
  const follow = () => {
    if (!victim.active) return stuck.destroy();
    stuck.setPosition(victim.x + offset.x, victim.y + offset.y).setDepth(victim.depth + 1);
  };
  follow();
  scene.events.on(Phaser.Scenes.Events.POST_UPDATE, follow);
  stuck.once(Phaser.GameObjects.Events.DESTROY, () =>
    scene.events.off(Phaser.Scenes.Events.POST_UPDATE, follow),
  );
  scene.tweens.add({
    targets: stuck,
    alpha: 0,
    delay: STUCK_MS,
    duration: FADE_MS,
    onComplete: () => stuck.destroy(),
  });
}
