/*
 * The HUD's panes (the menu bar, the action bar's skill buttons, the top right discs): flat dark
 * fills over the world, as pixel art. No edge, frost, blur or shine: the dark alone sets them apart.
 */

/** The CSS variable the game sets for how dark the world is behind the HUD (see daylight.ts). */
const PANE_WASH_VAR = "--pane-wash";

/** At full dark, how light a wash lies on a pane, so a dark pane still stands out from a dark world. */
const NIGHT_WASH = 0.16;

/** The HUD panes' variables for a night share, 0 by day to 1 in full dark. */
export function paneAtNight(night: number) {
  return {
    [PANE_WASH_VAR]: `rgba(255, 255, 255, ${(NIGHT_WASH * night).toFixed(3)})`,
  };
}

/** A pane's night wash as a background layer, over its own colour (`bg`). Flat, and clear by day. */
export const PANE_WASH_LAYER = `linear-gradient(var(${PANE_WASH_VAR}, transparent), var(${PANE_WASH_VAR}, transparent))`;
