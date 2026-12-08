import { useAppContext } from "@/client/hud/app/context";
import { Modal, KeyboardButton } from "@/ui";
import { PetsRow } from "./pets-row";
import { PET_GROUND_ATTR } from "./pet-ground";

/** The pets you caught, in their slots: their own window, opened from the menu bar. */
export const ModalPets = () => {
  const { setTabPets, zoom, bottomOffset } = useAppContext();
  const scale = Math.max(1, Number(zoom) || 1);
  const close = () => setTabPets(false);
  return (
    <>
      {/* Outside the window is the ground: a pet dragged onto it is let go, as onto the world */}
      <Modal.Overlay
        {...{ [PET_GROUND_ATTR]: true }}
        sx={{ backgroundColor: "shadow.50" }}
        onClick={close}
      />
      <Modal
        zoom={zoom}
        bottomOffset={bottomOffset}
        sx={{ maxWidth: `calc(100vw / ${scale} - 16px)` }}
      >
        <Modal.Header icon="./assets/icons/pets.png" sx={{ flex: "none" }}>
          Pets
        </Modal.Header>
        <Modal.Body sx={{ p: 3 }}>
          <PetsRow />
        </Modal.Body>
        <Modal.Footer sx={{ flex: "none" }}>
          <KeyboardButton sx={{ flex: 1 }} onClick={close} keyboardKey="ESCAPE">
            Close
          </KeyboardButton>
        </Modal.Footer>
      </Modal>
    </>
  );
};
