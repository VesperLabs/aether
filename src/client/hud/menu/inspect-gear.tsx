import { useEffect, useState } from "react";
import { EQUIPMENT_SLOTS } from "@/rules/inventory";
import { Flex, ItemSlot, KeyboardButton, Modal } from "@/ui";
import { useAppContext } from "@/client/hud/app/context";

/** Opens another player's gear, read-only: a plate's menu sends their id. */
const INSPECT_EVENT = "HERO_INSPECT";

/** Another player or an adventurer in the room, by either id: whose gear can be inspected. */
export const findInRoom = (
  { players, adventurers }: Pick<ReturnType<typeof useAppContext>, "players" | "adventurers">,
  id: string,
) =>
  [...(players ?? []), ...(adventurers ?? [])].find(
    (p) => String(p?.id) === id || String(p?.socketId) === id,
  );

export const inspectPlayer = (id: string) =>
  window.dispatchEvent(new CustomEvent(INSPECT_EVENT, { detail: id }));

/**
 * Another character's gear, in a window, while they're in the room. The slots get no
 * events: look, don't touch.
 */
export const InspectGear = () => {
  const context = useAppContext();
  const { zoom, bottomOffset } = context;
  const [id, setId] = useState<string>();
  useEffect(() => {
    const open = (event: Event) => setId((event as CustomEvent<string>).detail);
    window.addEventListener(INSPECT_EVENT, open);
    return () => window.removeEventListener(INSPECT_EVENT, open);
  }, []);
  const player = id ? findInRoom(context, id) : undefined;
  if (!player) return null;
  const close = () => setId(undefined);
  const scale = Math.max(1, Number(zoom) || 1);

  return (
    <>
      <Modal.Overlay sx={{ backgroundColor: "shadow.50" }} onClick={close} />
      <Modal
        zoom={zoom}
        bottomOffset={bottomOffset}
        sx={{ width: `min(260px, calc(100vw / ${scale} - 16px))` }}
      >
        <Modal.Header icon="./assets/icons/helmet.png" sx={{ flex: "none" }}>
          {player.profile?.userName ?? "Player"}
        </Modal.Header>
        <Modal.Body sx={{ p: 2 }}>
          <Flex sx={{ gap: 1, flexWrap: "wrap", justifyContent: "center" }}>
            {EQUIPMENT_SLOTS.map((slotKey) => (
              <ItemSlot
                key={slotKey}
                player={player}
                location="equipment"
                slotKey={slotKey}
                icon={`./assets/icons/${slotKey}.png`}
                item={player.equipment?.[slotKey] ?? null}
              />
            ))}
          </Flex>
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
