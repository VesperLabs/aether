import Phaser from "phaser";
import type { Player } from "./player";
import { parkShot, settleShot } from "./shot-impact";

/** How far from their middle, as a share of their body's size, a shot may sit: on them, not beside. */
const STICK_REACH = 0.6;
/** How long a glancing shot takes to drop to the ground, ms, and how far it tumbles, radians. */
const DROP_MS = 350;
const DROP_TURN = 1.4;
/** How long a dropped shot lies there, then fades, ms. */
const LIE_MS = 700;
const FADE_MS = 300;

/** A still copy of a shot, parked on whoever it reached. */
type ShotCopy = Phaser.GameObjects.Image | Phaser.GameObjects.Container;

/** How one kind of shot lands: the still copy it parks as, and what it does once the server says it hit. */
export interface Landing {
  copy: ShotCopy;
  /** It hit: the copy is shown where the server says, following them, and is this landing's to end. */
  onHit(copy: ShotCopy): void;
}

/**
 * Where on `victim`, from their feet, a shot `away` from their middle sits. It touched the edge of
 * their hit box, which can lie well outside what's drawn on a small body, so no further than their
 * size allows.
 */
function stickOffset(victim: Player, away: { x: number; y: number }) {
  const distance = Math.hypot(away.x, away.y);
  const reach = victim.bodySize * STICK_REACH;
  const pull = distance > reach ? reach / distance : 1;
  return { x: away.x * pull, y: victim.bodyCenterY + away.y * pull };
}

/** Fades `copy` out after `delay`, then destroys it. */
export function fadeShot(copy: ShotCopy, delay: number) {
  copy.scene.tweens.add({
    targets: copy,
    alpha: 0,
    delay,
    duration: FADE_MS,
    onComplete: () => copy.destroy(),
  });
}

/** Dodged or blocked: it never landed, so it bounces off and falls at their feet. */
function glance(copy: ShotCopy, victim: Player) {
  const side = Math.cos(copy.rotation) < 0 ? 1 : -1;
  copy.scene.tweens.add({
    targets: copy,
    x: copy.x + side * victim.bodySize * 0.5,
    y: victim.y,
    rotation: copy.rotation + side * DROP_TURN,
    duration: DROP_MS,
    ease: "Quad.easeIn",
    onComplete: () => fadeShot(copy, LIE_MS),
  });
}

/**
 * A shot that reached `victim` on this screen parks on them, unseen and moving with them, until the
 * server says how it went: it lands (`landing.onHit`), glances off and drops when dodged or blocked,
 * or never shows at all if it didn't reach them there. Drawn while waiting, a miss would look like a
 * hit. It waits no longer than the shot itself would have flown (`msLeft`), and is gone with them if
 * they go first. `shot` is what the server's word finds it by, where it stopped and how long it had
 * left; `victimId` is who the server knows them as.
 */
export function parkOn(
  shot: { x: number; y: number; msLeft(): number },
  { victim, victimId }: { victim: Player; victimId: string },
  { copy, onHit }: Landing,
) {
  const { scene } = victim;
  const fromMiddle = (at: { x: number; y: number }) =>
    stickOffset(victim, { x: at.x, y: at.y - victim.bodyCenterY });
  let offset = fromMiddle({ x: shot.x - victim.x, y: shot.y - victim.y });
  copy.setVisible(false);
  const follow = () => {
    if (!victim.active) return copy.destroy();
    copy.setPosition(victim.x + offset.x, victim.y + offset.y).setDepth(victim.depth + 1);
  };
  const unfollow = () => scene.events.off(Phaser.Scenes.Events.POST_UPDATE, follow);
  follow();
  scene.events.on(Phaser.Scenes.Events.POST_UPDATE, follow);
  const timeout = scene.time.delayedCall(Math.max(0, shot.msLeft()), () => settleShot(shot));
  copy.once(Phaser.GameObjects.Events.DESTROY, () => {
    unfollow();
    timeout.remove();
    settleShot(shot);
  });

  parkShot(shot, victimId, (impact) => {
    timeout.remove();
    if (!copy.active) return;
    if (!impact) return copy.destroy();
    copy.setVisible(true);
    if (impact.outcome !== "hit") {
      unfollow();
      return glance(copy, victim);
    }
    offset = fromMiddle(impact);
    follow();
    onHit(copy);
  });
}
