import { Box } from "@/ui";
import { MINI_MAP_MARGIN, MINI_MAP_OPEN_VAR } from "@/client/views/minimap-size";
import { useAppContext } from "./context";
import { useMiniMapRight, useMiniMapSize } from "./use-mini-map-size";

/* Read from the minimap's own tween, so the frame's edge stays on the map's edge every frame. */
const open = `var(${MINI_MAP_OPEN_VAR}, 0)`;

/** The ring around the minimap, opening and closing with it. Settings turn the minimap on and off. */
export const MenuGlobalKeys = () => {
  const { zoom } = useAppContext();
  const miniMapSize = useMiniMapSize();
  const miniMapRight = useMiniMapRight();
  /* From the middle of the circle, whose edge moves in by this much as it closes */
  const closedInset = `calc(${miniMapSize / 2}px * (1 - ${open}))`;
  /* Match the player portrait frame, whose 1px lines are drawn inside the HUD's scale. */
  const line = Number((1.25 * parseFloat(String(zoom))).toFixed(1)) || 1;
  return (
    <Box
      sx={{
        position: "fixed",
        top: `calc(${MINI_MAP_MARGIN - line * 2}px + ${closedInset})`,
        right: `calc(${miniMapRight - line * 2}px + ${closedInset})`,
        width: `calc(${miniMapSize}px * ${open} + ${line * 4}px)`,
        height: `calc(${miniMapSize}px * ${open} + ${line * 4}px)`,
        borderRadius: "50%",
        border: `${line}px solid #000`,
        boxShadow: `inset 0 0 0 ${line}px #FFF`,
        pointerEvents: "none",
        zIndex: "minimap",
        opacity: open,
      }}
    />
  );
};
