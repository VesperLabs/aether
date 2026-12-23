import { getAngleFromDirection } from "@/rules/world";
import type { Player } from "@/client/views/player";
import { getMoveInput } from "./move-input";
import { getSelectedFoeAngle } from "./selected-foe";

/**
 * Which way a melee swing is aimed, in radians: the held aim while actively aiming, else the way
 * the player is pushing to move (the hero stands still to swing; two keys make a diagonal), else
 * the way the hero faces. Never a stale aim left over from an earlier shot.
 */
export function getSwingAngle(hero: Player, joystick?: { deltaX: number; deltaY: number }) {
  if (hero.state.isAiming && hero.state.lastAngle !== undefined) return hero.state.lastAngle;
  /* A foe picked with a click takes the swing, whichever way the hero walks */
  const foeAngle = getSelectedFoeAngle({ x: hero.x, y: hero.y + hero.bodyOffsetY });
  if (foeAngle !== undefined) return foeAngle;
  const input = getMoveInput(joystick);
  if (input.x || input.y) return Math.atan2(input.y, input.x);
  return (getAngleFromDirection(hero.direction) * Math.PI) / 180;
}
