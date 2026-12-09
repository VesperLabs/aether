import { heldSince } from "./held-keys";
import { getBindings, type BindAction } from "./key-bindings";
import { getGamepadStick } from "./gamepad";

/** When the action's earliest-held bound key went down, or undefined when none is held. */
export function heldAction(action: BindAction) {
  const times = getBindings()
    .keyboard[action].map(heldSince)
    .filter((t) => t !== undefined);
  return times.length ? Math.max(...times) : undefined;
}

const isHeld = (action: BindAction) => (heldAction(action) === undefined ? 0 : 1);

/**
 * The way the player is pushing to move, whether or not the hero can: the touch joystick, else a
 * controller's left stick, else the movement keys (two held make a diagonal). Zero when idle.
 */
export function getMoveInput(joystick?: { deltaX: number; deltaY: number }) {
  if (joystick?.deltaX || joystick?.deltaY) return { x: joystick.deltaX, y: joystick.deltaY };
  const stick = getGamepadStick();
  if (stick.x || stick.y) return stick;
  return {
    x: isHeld("moveRight") - isHeld("moveLeft"),
    y: isHeld("moveDown") - isHeld("moveUp"),
  };
}
