/** The minimap's width and height, and on a small screen, a quarter smaller, px. */
const MINI_MAP_FULL = 160;
const MINI_MAP_SMALL = 120;
/** Narrower than this, the screen is small and the minimap shrinks, px. */
const SMALL_SCREEN_WIDTH = 720;

/** The minimap's size for the window as it is now: smaller on a small screen. */
export const getMiniMapSize = () =>
  window.innerWidth < SMALL_SCREEN_WIDTH ? MINI_MAP_SMALL : MINI_MAP_FULL;
/** Gap between the minimap and the top-right corner of the screen. */
export const MINI_MAP_MARGIN = 12;
/** CSS's match for the camera tween's `Sine.easeInOut`. */
export const MINI_MAP_EASE = "cubic-bezier(.37,0,.63,1)";
/** The camera tweens these, and the HUD's frame around it transitions in step. */
export const MINI_MAP_OPEN_MS = 340;
export const MINI_MAP_CLOSE_MS = 280;
/** CSS variable with how open the minimap is, 0 to 1: the camera's tween sets it, the HUD's frame follows. */
export const MINI_MAP_OPEN_VAR = "--minimap-open";
