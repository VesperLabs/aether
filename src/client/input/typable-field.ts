const TYPABLE_TAGS = ["INPUT", "TEXTAREA", "SELECT", "A"];

export function isTypableFieldActive() {
  const activeElement = document.activeElement;
  return !!activeElement && TYPABLE_TAGS.includes(activeElement.tagName);
}

let blurring = false;

/**
 * Phaser cancels presses on the canvas, so touching the game never blurs a focused field (a
 * window's search box, chat) and the hero stays frozen while it keeps focus. Blur it by hand.
 */
export function blurFieldsOnGamePress() {
  if (blurring) return;
  blurring = true;
  window.addEventListener(
    "pointerdown",
    (e) => {
      if (!(e.target instanceof HTMLCanvasElement) || !isTypableFieldActive()) return;
      (document.activeElement as HTMLElement).blur();
    },
    true,
  );
}
