import { DEFAULT_USER_SETTINGS, type UserSettings } from "@/rules/world";
import { setControlScheme } from "@/client/input/control-scheme";
import { savedName } from "@/client/net/device-settings";
import { useAppContext } from "@/client/hud/app/context";

/** Sets a user setting locally and, when logged in, persists it (`users.userSettings.*`). */
export const usePersistSetting = () => {
  const { setUserSettings, socket, isLoggedIn } = useAppContext();
  return <K extends keyof UserSettings>(name: K, value: UserSettings[K]) => {
    setUserSettings((prev) => ({
      ...DEFAULT_USER_SETTINGS,
      ...(prev ?? {}),
      [name]: value,
    }));
    if (name === "controlScheme") setControlScheme(value as UserSettings["controlScheme"]);
    if (isLoggedIn) {
      /* Desktop and mobile keep their own minimap and movement (see device-settings.ts) */
      socket.emit("updateUserSetting", { name: savedName(name), value });
    }
  };
};
