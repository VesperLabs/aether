import { DEFAULT_USER_SETTINGS, type UserSettings } from "@/rules/world";
import { isMobile } from "@/ui/kit/is-mobile";

/**
 * Settings the account keeps twice, once for desktop and once for mobile (its `…OnMobile` twin),
 * as they suit the screen and not the player. In memory each goes by its plain name, holding this
 * device's own copy.
 */
const SPLIT = ["showMinimap", "controlScheme"] as const;
type Split = (typeof SPLIT)[number];

const mobileName = (name: Split) => `${name}OnMobile` as const;
const isSplit = (name: string): name is Split => (SPLIT as readonly string[]).includes(name);

/** Until chosen: a desktop shows the minimap and points and clicks; a phone hides it and steers a stick. */
const DEVICE_DEFAULTS: Required<Pick<UserSettings, Split>> = {
  showMinimap: !isMobile,
  controlScheme: isMobile ? "joystick" : "click",
};

/** The name a setting is saved under from this kind of device. */
export const savedName = (name: string) => (isMobile && isSplit(name) ? mobileName(name) : name);

/** The setting a saved one is here, or undefined when it's the other kind of device's copy. */
export function localName(saved: string): string | undefined {
  for (const name of SPLIT) {
    if (saved === name) return isMobile ? undefined : name;
    if (saved === mobileName(name)) return isMobile ? name : undefined;
  }
  return saved;
}

/** The saved settings as this device uses them: its own kind's copy of each split one, else its default. */
export function forThisDevice(saved?: Partial<UserSettings>): UserSettings {
  const own = <K extends Split>(name: K) =>
    (isMobile ? saved?.[mobileName(name)] : saved?.[name]) ?? DEVICE_DEFAULTS[name];
  return {
    ...DEFAULT_USER_SETTINGS,
    ...saved,
    showMinimap: own("showMinimap") as boolean,
    controlScheme: own("controlScheme") as UserSettings["controlScheme"],
  };
}

/** A fresh session's settings on this device, before the saved ones arrive. */
export const DEVICE_USER_SETTINGS = forThisDevice();
