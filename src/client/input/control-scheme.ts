import type { ControlScheme } from "@/rules/world";
import { DEVICE_USER_SETTINGS } from "@/client/net/device-settings";

/**
 * How the mouse or a finger moves the hero, read every frame by the input code. Saved on the
 * account once for desktop and once for mobile (see device-settings.ts); this holds this device's.
 */
let scheme: ControlScheme = DEVICE_USER_SETTINGS.controlScheme ?? "click";
const listeners = new Set<() => void>();

export const getControlScheme = () => scheme;

export function subscribeControlScheme(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Switches the scheme here; saving it on the account is the settings' job. */
export function setControlScheme(next: ControlScheme | undefined) {
  if (!next || next === scheme) return;
  scheme = next;
  listeners.forEach((listener) => listener());
}
