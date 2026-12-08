import { useEffect, useState } from "react";
import { Box, Callout, NotificationBadge, Portal } from "@/ui";
import { useAppContext } from "@/client/hud/app/context";
import { DiscButton, DiscIcon, PANE_PILL } from "@/client/hud/app/pane-disc";
import { ModalLevelRewards } from "./modal-level-rewards";

/*
 * The newest reward level each character has opened the picker for. Kept outside the button, which
 * unmounts while no reward waits, so the hint stays gone until a new level brings another. By
 * character, so a fresh one (lower levels) still gets its hint without a reload.
 */
const seenThrough = new Map<string, number>();

/**
 * A disc with a count of level rewards waiting; hidden when there are none. Opens their picker.
 * A reward from a level not yet looked at shows a hint under it, gone once the picker opens.
 */
export const LevelRewardsButton = () => {
  const { hero } = useAppContext();
  const [isOpen, setIsOpen] = useState(false);
  const [, setSeen] = useState(0);
  const rewards = hero?.levelRewards ?? [];
  const count = rewards.length;
  /* The last one taken hides this before the picker can close itself: close it, or it reopens on the next level */
  useEffect(() => {
    if (!count) setIsOpen(false);
  }, [count]);
  if (!count) return null;
  const heroId = hero?.id ?? "";
  const seen = seenThrough.get(heroId) ?? 0;
  const newest = Math.max(...rewards.map((reward) => reward.level));
  const open = () => {
    seenThrough.set(heroId, Math.max(seen, newest));
    setSeen(newest);
    setIsOpen(true);
  };
  return (
    <>
      <Box sx={{ ...PANE_PILL, position: "relative" }}>
        <DiscButton label="Level rewards" onClick={open}>
          <DiscIcon src="./assets/icons/star.png" />
        </DiscButton>
        <NotificationBadge count={count} />
        {newest > seen && !isOpen && <Callout>Pick a level reward!</Callout>}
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
