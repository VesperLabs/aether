import { useCallback, useEffect, useState } from "react";
import { Flex, isMobile } from "@/ui";
import { useViewportSizeEffect } from "@/ui/kit/hooks";
import { MINI_MAP_EASE, MINI_MAP_MARGIN, MINI_MAP_OPEN_MS } from "@/client/views/minimap-size";
import { useAppContext } from "@/client/hud/app/context";
import { MusicPlayer } from "@/client/hud/music/music-player";
import { NetStatsButton } from "@/client/hud/net-stats/net-stats-button";
import { SkyDisc } from "@/client/hud/sky-disc/sky-disc";
import { LevelRewardsButton } from "@/client/hud/level-rewards/level-rewards-button";
import { MinimapButton } from "./minimap-button";
import { PLAQUE_DROP } from "./map-plaque";
import { SettingsButton } from "@/client/hud/settings/settings-button";
import { useMiniMapSize } from "./use-mini-map-size";

/** Gap between the bar and the minimap's left edge, or its bottom on a narrow screen. */
const MINIMAP_GAP = 6;
/** Narrower than this, at the HUD's scale, and the discs go under the minimap, px. */
const NARROW_WIDTH = 720;

/** The row of pane discs beside the minimap's top left (under it on a phone): the minimap itself while it's shut, the sky (season and time), net stats, music, settings, then level rewards waiting. */
export const TopRightBar = () => {
  const { userSettings, zoom } = useAppContext();
  const miniMapSize = useMiniMapSize();
  const scale = isMobile ? 1 : Number(zoom) || 1;
  const showMinimap = !!userSettings?.showMinimap;
  const { isNarrow, isSettling } = useIsNarrow(scale);
  /* A phone or a small window: the discs go under the minimap, in one row growing left, so a
   * disc opening into a pane never pushes the rest onto another line */
  const isUnder = (isMobile || isNarrow) && showMinimap;

  const right = MINI_MAP_MARGIN + (!isUnder && showMinimap ? miniMapSize + MINIMAP_GAP : 0);
  /* Under the map's name plaque too, where it hangs below the minimap */
  const top = MINI_MAP_MARGIN + (isUnder ? miniMapSize + PLAQUE_DROP + MINIMAP_GAP : 0);
  return (
    <Flex
      sx={{
        position: "fixed",
        top,
        right,
        /* Slides with the minimap opening and closing, but jumps when a resize moves it under */
        transition: isSettling ? "none" : `right ${MINI_MAP_OPEN_MS}ms ${MINI_MAP_EASE}`,
        transform: `scale(${scale})`,
        transformOrigin: "top right",
        /* Under the menus, which open over it */
        zIndex: "minimap",
        flexDirection: "row-reverse",
        alignItems: "flex-start",
        gap: "4px",
        pointerEvents: "none",
      }}
    >
      {!isMobile && <MinimapButton shown={!userSettings?.showMinimap} />}
      <SkyDisc />
      <NetStatsButton />
      <MusicPlayer />
      <SettingsButton />
      <LevelRewardsButton />
    </Flex>
  );
};

/** How long after a resize flips the layout it jumps rather than slides, ms. */
const SETTLE_MS = 400;

/**
 * Whether the window is narrower than `NARROW_WIDTH` at the HUD's `scale`, following resizes and
 * zoom, and whether it just flipped (`isSettling`), for the bar to jump to its new place.
 */
function useIsNarrow(scale: number) {
  const measure = useCallback(() => window.innerWidth / scale < NARROW_WIDTH, [scale]);
  const [state, setState] = useState(() => ({ isNarrow: measure(), isSettling: false }));
  useViewportSizeEffect(
    useCallback(() => {
      const isNarrow = measure();
      setState((prev) => (prev.isNarrow === isNarrow ? prev : { isNarrow, isSettling: true }));
    }, [measure]),
  );
  /* The scale changes with the zoom setting, not only on resize */
  const now = measure();
  if (now !== state.isNarrow) setState({ isNarrow: now, isSettling: true });
  useEffect(() => {
    if (!state.isSettling) return;
    const timer = setTimeout(() => setState((prev) => ({ ...prev, isSettling: false })), SETTLE_MS);
    return () => clearTimeout(timer);
  }, [state.isSettling]);
  return { isNarrow: now, isSettling: state.isSettling };
}
