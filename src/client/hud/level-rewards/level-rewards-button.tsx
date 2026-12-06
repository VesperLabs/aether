import { useState } from "react";
import { Box, NotificationBadge, Portal } from "@/ui";
import { useAppContext } from "@/client/hud/app/context";
import { DiscButton, PANE_PILL } from "@/client/hud/app/pane-disc";
import { ModalLevelRewards } from "./modal-level-rewards";

/** A disc with a count of level rewards waiting; hidden when there are none. Opens their picker. */
export const LevelRewardsButton = () => {
  const { hero } = useAppContext();
  const [isOpen, setIsOpen] = useState(false);
  const count = hero?.levelRewards?.length ?? 0;
  if (!count) return null;
  return (
    <>
      <Box sx={{ ...PANE_PILL, position: "relative" }}>
        <DiscButton label="Level rewards" onClick={() => setIsOpen(true)}>
          <img src="./assets/icons/star.png" alt="" style={{ imageRendering: "pixelated" }} />
        </DiscButton>
        <NotificationBadge count={count} />
      </Box>
      {isOpen && (
        /* Out of the bar: its scale would make it the frame the modal centres in */
        <Portal container={document.body}>
          <ModalLevelRewards onClose={() => setIsOpen(false)} />
        </Portal>
      )}
    </>
  );
};
