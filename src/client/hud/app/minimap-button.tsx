import { Box, KeyboardKey } from "@/ui";
import { useKeyFor } from "@/client/hud/settings/use-key-bindings";
import { MINI_MAP_CLOSE_MS, MINI_MAP_EASE, MINI_MAP_OPEN_MS } from "@/client/views/minimap-size";
import { useAppContext } from "./context";
import { DISC_SIZE, DiscButton, PANE_PILL } from "./pane-disc";

/** A folded map: three panels, the middle one shaded. */
const MapIcon = () => (
  <svg viewBox="0 0 12 12" style={{ width: 12, height: 12, display: "block" }}>
    <path d="M1 2.5 4 1.5 8 2.5 11 1.5V9.5L8 10.5 4 9.5 1 10.5Z" fill="#c9b27c" />
    <path d="M4 1.5 8 2.5V10.5L4 9.5Z" fill="#8f7a4a" />
  </svg>
);

/** The bar's gap, taken back while the disc is shut so the bar doesn't jump. */
const BAR_GAP = 4;

/**
 * The shut minimap, shrunk to a disc in the top bar: click it (or A on it) to open it again.
 * Always mounted, growing and shrinking in step with the minimap's own tween.
 */
export const MinimapButton = ({ shown }: { shown: boolean }) => {
  const { userSettings, socket } = useAppContext();
  const minimapKey = useKeyFor("minimap");
  /* Grows as the minimap shuts, shrinks as it opens */
  const ms = shown ? MINI_MAP_CLOSE_MS : MINI_MAP_OPEN_MS;
  const ease = `${ms}ms ${MINI_MAP_EASE}`;
  return (
    <Box
      sx={{
        width: shown ? DISC_SIZE : 0,
        /* Or as a flex item it keeps its pill's width and pushes the sky into the minimap */
        minWidth: 0,
        flexShrink: 0,
        ml: shown ? 0 : `-${BAR_GAP}px`,
        opacity: shown ? 1 : 0,
        transform: `scale(${shown ? 1 : 0})`,
        transformOrigin: "center right",
        /* Hidden once shrunk, so it's neither clicked nor a stop for the controller */
        visibility: shown ? "visible" : "hidden",
        transition: `width ${ease}, margin ${ease}, opacity ${ease}, transform ${ease}, visibility 0s ${shown ? 0 : ms}ms`,
      }}
    >
      <Box sx={{ ...PANE_PILL, position: "relative" }}>
        <DiscButton
          label="Minimap"
          onClick={() =>
            socket.emit("updateUserSetting", {
              name: "showMinimap",
              value: !userSettings.showMinimap,
            })
          }
        >
          <MapIcon />
        </DiscButton>
        {/* Shown only: the minimap's own key badge already toggles it on the key */}
        <KeyboardKey
          name={minimapKey ?? ""}
          showOnly
          hidden={!minimapKey}
          /* Out past the pill's rim, as the controller's A on a disc is */
          sx={{ right: "-2px", bottom: "-2px" }}
        />
      </Box>
    </Box>
  );
};
