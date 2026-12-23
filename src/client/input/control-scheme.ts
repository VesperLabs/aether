/**
 * How the mouse or a finger moves the hero: walk to where you click or tap, or drag a joystick.
 * Saved per device (localStorage), so a phone and a desktop can each keep their own.
 */
export type ControlScheme = "click" | "joystick";

const STORAGE_KEY = "aether.controlScheme";

/* The same on every device, so phones and desktops play alike */
const defaultScheme = (): ControlScheme => "click";

function load(): ControlScheme {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    return saved === "click" || saved === "joystick" ? saved : defaultScheme();
  } catch {
    return defaultScheme();
  }
}

let scheme = load();
const listeners = new Set<() => void>();

export const getControlScheme = () => scheme;

export function subscribeControlScheme(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function setControlScheme(next: ControlScheme) {
  scheme = next;
  try {
    localStorage.setItem(STORAGE_KEY, next);
  } catch {
    /* Private windows may refuse; the setting still holds until reload */
  }
  listeners.forEach((listener) => listener());
}
