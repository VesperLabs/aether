import { useState } from "react";
import { Box, Callout, NotificationBadge, Portal } from "@/ui";
import { useAppContext } from "@/client/hud/app/context";
import { DiscButton, PANE_PILL } from "@/client/hud/app/pane-disc";
import { ModalLevelRewards } from "./modal-level-rewards";

/*
 * The newest reward level the player has opened the picker for. Kept outside the button, which
 * unmounts while no reward waits, so the hint stays gone until a new level brings another.
 */
let seenThrough = 0;

/**
 * A disc with a count of level rewards waiting; hidden when there are none. Opens their picker.
 * A reward from a level not yet looked at shows a hint under it, gone once the picker opens.
 */
export const LevelRewardsButton = () => {
  const { hero } = useAppContext();
  const [isOpen, setIsOpen] = useState(false);
  const [, setSeen] = useState(seenThrough);
  const rewards = hero?.levelRewards ?? [];
  const count = rewards.length;
  if (!count) return null;
  const newest = Math.max(...rewards.map((reward) => reward.level));
  const open = () => {
    seenThrough = Math.max(seenThrough, newest);
    setSeen(seenThrough);
    setIsOpen(true);
  };
  return (
    <>
      <Box sx={{ ...PANE_PILL, position: "relative" }}>
        <DiscButton label="Level rewards" onClick={open}>
          <img src="./assets/icons/star.png" alt="" style={{ imageRendering: "pixelated" }} />
        </DiscButton>
        <NotificationBadge count={count} />
        {newest > seenThrough && !isOpen && <Callout>Pick a level reward!</Callout>}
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
