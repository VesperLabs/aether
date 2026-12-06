import { Box, Icon } from "@/ui/kit";
import { ModBurstLoop } from "./mod-burst";
import { SlotAmount } from "./slot-amount";
import { STYLE_NON_EMPTY } from "./slot-style";

/*
 * Gold and exp art is drawn at twice its size: clipped to its slot, and deaf to the pointer, or it
 * spills over the item reward beside it (and out of its tooltip) and takes their hover.
 */
const REWARD_BOX = {
  position: "relative",
  overflow: "hidden",
  "& .icon": { pointerEvents: "none" },
} as const;

/**
 * A reward that isn't an item (gold, exp): its icon in a slot with the amount, framed by `rarity`.
 * Chosen (`beckons`), the same starburst turns behind it as behind a chosen item's slot.
 */
export const RewardBox = ({
  icon,
  amount,
  rarity,
  size = "106%",
  beckons,
}: {
  icon: string;
  amount: number;
  rarity: string;
  /** How much of the slot the art covers before it's drawn at twice its size. */
  size?: string;
  beckons?: boolean;
}) => (
  /* Clipped to the slot like an item's, the burst behind the art */
  <Box sx={{ ...STYLE_NON_EMPTY({ rarity }), ...REWARD_BOX }}>
    {beckons && <ModBurstLoop />}
    <SlotAmount>{amount}</SlotAmount>
    <Icon
      icon={icon}
      sx={{ position: "relative", zIndex: 1, width: size, height: size, transform: "scale(2)" }}
    />
  </Box>
);
