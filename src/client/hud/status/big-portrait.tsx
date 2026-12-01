import { useState } from "react";
import type { ThemeUIStyleObject } from "theme-ui";
import { Box, PlayerRender, PORTRAIT_RISE, PORTRAIT_STEP_MS, theme } from "@/ui";
import type { HudCharacter } from "@/client/hud/app/context";
import { OVERHANG_ATTR } from "@/client/hud/menu/use-overhang-padding";

export function BigPortrait({
  player,
  filteredSlots,
  width = 160,
  height,
  showShadow = true,
  walking = false,
  rise = false,
  sx,
}: {
  player?: Partial<HudCharacter> | null;
  filteredSlots?: string[];
  width?: number;
  height?: number;
  showShadow?: boolean;
  /** Walks in place facing the viewer, as the sprite does in the game. */
  walking?: boolean;
  /** Steps up into view once drawn, as at login. */
  rise?: boolean;
  sx?: ThemeUIStyleObject;
}) {
  const [isDrawn, setIsDrawn] = useState(false);
  return (
    <Box
      sx={{
        position: "relative",
        width: width,
        maxWidth: width,
        alignSelf: "end",
        pointerEvents: "none",
        ...sx,
      }}
    >
      <Box
        {...{ [OVERHANG_ATTR]: true }}
        sx={{
          bottom: `3px`,
          height: height ?? width * 1.5,
          width: width,
          overflow: "hidden",
          position: "absolute",
          zIndex: 2,
          ...(rise && (isDrawn ? PORTRAIT_RISE : { opacity: 0 })),
        }}
      >
        <PlayerRender
          player={player ?? undefined}
          filteredSlots={filteredSlots}
          walking={walking && "down"}
          stepMs={PORTRAIT_STEP_MS}
          onLoadComplete={setIsDrawn}
          sx={{
            transform: `translate(-50%, 0) scale(3)`,
            top: "50%",
            left: "50%",
          }}
        />
      </Box>
      {showShadow && (
        <Box
          sx={{
            zIndex: 0,
            background: "shadow.10",
            borderRadius: "12px",
            width: "100%",
            height: width / 4,
            bottom: 0,
            position: "absolute",
            borderBottom: `3px solid ${theme.colors.shadow[30]}`,
          }}
        />
      )}
    </Box>
  );
}
