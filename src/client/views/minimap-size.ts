import { getHudZoomFor } from "@/ui/kit/hud-scale";
import { isMobile } from "@/ui/kit/is-mobile";

/** The minimap's width and height, and on a small screen, a quarter smaller, px. */
const MINI_MAP_FULL = 160;
const MINI_MAP_SMALL = 120;
/** Narrower than this, the screen is small and the minimap shrinks, px. */
const SMALL_SCREEN_WIDTH = 720;

/** The minimap's size for the window as it is now: smaller on a small screen. */
export const getMiniMapSize = () =>
  window.innerWidth < SMALL_SCREEN_WIDTH ? MINI_MAP_SMALL : MINI_MAP_FULL;
/** Gap between the screen's top and right edges and the top bar's discs, and the minimap's top. */
export const MINI_MAP_MARGIN = 12;
/** The top bar's column of discs down the right edge: a disc (30) in its pill (4 each side), px. */
const DISC_RAIL_WIDTH = 38;
/** Gap between that column and the minimap, px. */
const RAIL_GAP = 6;

/** The HUD's scale for the window as it is now: the top bar is drawn at it on desktop, never on a phone. */
const hudScale = () =>
  isMobile ? 1 : Number(getHudZoomFor(window.innerWidth, window.innerHeight)) || 1;

/** How far the minimap sits from the screen's right edge: left of the top bar's column of discs, px. */
export const getMiniMapRight = () => MINI_MAP_MARGIN + DISC_RAIL_WIDTH * hudScale() + RAIL_GAP;
/** The camera tweens these, and the HUD's frame around it transitions in step. */
export const MINI_MAP_OPEN_MS = 340;
export const MINI_MAP_CLOSE_MS = 280;
/** CSS variable with how open the minimap is, 0 to 1: the camera's tween sets it, the HUD's frame follows. */
export const MINI_MAP_OPEN_VAR = "--minimap-open";
