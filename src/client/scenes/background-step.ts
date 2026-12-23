import Phaser from "phaser";

/* A hidden tab draws no frames, so Phaser pauses its loop: every hit, swing and drop the socket
 * delivers meanwhile queues its tweens and timers, and they all play at once when you come back.
 * While hidden, keep updating the game without drawing it, so they play out unseen. */

/** How often to step while hidden; browsers throttle background timers to about once a second. */
const INTERVAL_MS = 250;
/** One update's length: short enough that physics and tweens advance as they would on screen. */
const SLICE_MS = 50;
/** Most catch-up per wake, for timers throttled to a minute: long effects are done by then. */
const MAX_CATCH_UP_MS = 5000;

/** Keeps the game updating, without rendering, while the tab is hidden. */
export function stepWhileHidden(game: Phaser.Game) {
  let timer: ReturnType<typeof setInterval> | undefined;
  let last = 0;

  const step = () => {
    const now = performance.now();
    let behind = Math.min(now - last, MAX_CATCH_UP_MS);
    last = now;
    for (let at = now - behind; behind > 0; behind -= SLICE_MS, at += SLICE_MS) {
      game.headlessStep(at, Math.min(SLICE_MS, behind));
    }
  };

  game.events.on(Phaser.Core.Events.HIDDEN, () => {
    last = performance.now();
    timer ??= setInterval(step, INTERVAL_MS);
  });
  game.events.on(Phaser.Core.Events.VISIBLE, () => {
    clearInterval(timer);
    timer = undefined;
  });
}
