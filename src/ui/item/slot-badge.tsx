import type { ReactNode } from "react";
import { Flex, Icon, Text, Tooltip } from "@/ui/kit";
import { SLOT_SIZE } from "./slot-style";

/** The space between two badges stacked beside a slot, px. */
export const BADGE_GAP = 4;
/** Two stacked badges and the gap between them are exactly one slot tall. */
const BADGE_HEIGHT = (SLOT_SIZE - BADGE_GAP) / 2;

/**
 * A dark badge set beside slots: an icon and a short value (the hero's gold, a shop's restock
 * time, a forge's price). Hovering it explains what it means.
 */
export const SlotBadge = ({
  icon,
  iconSrc,
  tooltipId,
  tooltip,
  color = "text",
  onClick,
  children,
}: {
  /** A HUD icon's name: `gold`, `clock`. */
  icon: string;
  /** The icon's own art instead, by path (an item's texture). */
  iconSrc?: string;
  tooltipId: string;
  tooltip: ReactNode;
  color?: string;
  /** Makes the badge a control: the hero's gold opens the drop modal. */
  onClick?: () => void;
  children: ReactNode;
}) => (
  <>
    <Flex
      data-tooltip-id={tooltipId}
      data-tooltip-place="bottom"
      onClick={onClick}
      role={onClick ? "button" : undefined}
      sx={{
        cursor: onClick ? "pointer" : undefined,
        alignItems: "center",
        gap: 1,
        flexShrink: 0,
        bg: "shadow.30",
        borderRadius: 6,
        height: BADGE_HEIGHT,
        pl: "2px",
        pr: 2,
        pointerEvents: "all",
      }}
    >
      {/* The HUD's icons are 16px art: a 20px box holds one with a pixel to spare */}
      <Icon icon={iconSrc ?? `./assets/icons/${icon}.png`} size={20} />
      <Text
        sx={{
          color,
          fontWeight: "bold",
          textShadow: "1px 1px 0 #000",
          /* Every digit as wide, so a ticking time doesn't shuffle */
          fontVariantNumeric: "tabular-nums",
        }}
      >
        {children}
      </Text>
    </Flex>
    <Tooltip id={tooltipId}>
      <Text>{tooltip}</Text>
    </Tooltip>
  </>
);
