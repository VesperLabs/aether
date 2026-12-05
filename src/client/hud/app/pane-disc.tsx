import type { MouseEvent, ReactNode } from "react";
import type { ThemeUIStyleObject } from "theme-ui";
import { Box, PANE_WASH_LAYER } from "@/ui";

/** The collapsed disc's size. */
export const DISC_SIZE = 30;

/** The pane behind every top right bar button. */
export const PANE_PILL: ThemeUIStyleObject = {
  p: "4px",
  borderRadius: 999,
  bg: "shadow.30",
  backgroundImage: PANE_WASH_LAYER,
  pointerEvents: "all",
};

/** The round button inside a pane pill. */
export const DiscButton = ({
  label,
  onClick,
  dim,
  children,
}: {
  label: string;
  onClick: () => void;
  dim?: boolean;
  children: ReactNode;
}) => (
  <Box
    as="button"
    aria-label={label}
    title={label}
    onClick={onClick}
    /* Never keep focus from a click, or Enter (open chat) presses it again */
    onMouseDown={(e: MouseEvent) => e.preventDefault()}
    sx={{
      all: "unset",
      cursor: "pointer",
      flexShrink: 0,
      width: DISC_SIZE - 8,
      height: DISC_SIZE - 8,
      borderRadius: "50%",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      fontSize: "9px",
      color: "white",
      bg: "shadow.30",
      opacity: dim ? 0.6 : 1,
      "&:hover": { opacity: 1 },
    }}
  >
    {children}
  </Box>
);
