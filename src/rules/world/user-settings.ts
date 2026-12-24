/** How the mouse or a finger moves the hero: walk to where you click or tap, or drag a joystick. */
export type ControlScheme = "click" | "joystick";

export interface UserSettings {
  playMusic: boolean;
  /** 0 to 1 slider position */
  musicVolume: number;
  playSfx: boolean;
  /** 0 to 1 slider position */
  sfxVolume: number;
  /* Kept once for desktop and once for mobile (`…OnMobile`), unset until chosen: see
   * client/net/device-settings.ts */
  showMinimap?: boolean;
  showMinimapOnMobile?: boolean;
  controlScheme?: ControlScheme;
  controlSchemeOnMobile?: ControlScheme;
  videoChat: boolean;
  charLevels: boolean;
  screenShake: boolean;
}

/** What a new account starts with. The minimap is left unset, for the device to decide. */
export const DEFAULT_USER_SETTINGS: UserSettings = {
  playMusic: true,
  musicVolume: 0.5,
  playSfx: true,
  sfxVolume: 0.5,
  videoChat: false,
  charLevels: true,
  screenShake: true,
};
