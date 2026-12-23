import { ModalSettings } from "@/client/hud/settings/modal-settings";
import { ModalPets } from "@/client/hud/pets/modal-pets";
import { ModalProfile } from "@/client/hud/profile/modal-profile";
import { ModalSocial } from "@/client/hud/social/modal-social";
import { InspectGear } from "@/client/hud/menu/inspect-gear";
import { useAppContext } from "./context";

/** The windows the menu bar and top bar open over the game, once logged in. */
export const MenuModals = () => {
  const { isLoggedIn, tabSettings, tabPets, tabSocial, tabProfile } = useAppContext();
  if (!isLoggedIn) return null;
  return (
    <>
      {tabSettings && <ModalSettings />}
      {tabPets && <ModalPets />}
      {tabSocial && <ModalSocial />}
      {tabProfile && <ModalProfile />}
      <InspectGear />
    </>
  );
};
