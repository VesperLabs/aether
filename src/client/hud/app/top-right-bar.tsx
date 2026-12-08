import { Flex, isMobile } from "@/ui";
import {
  MINI_MAP_EASE,
  MINI_MAP_MARGIN,
  MINI_MAP_OPEN_MS,
  MINI_MAP_SIZE,
} from "@/client/views/minimap-size";
import { useAppContext } from "@/client/hud/app/context";
import { MusicPlayer } from "@/client/hud/music/music-player";
import { NetStatsButton } from "@/client/hud/net-stats/net-stats-button";
import { SkyDisc } from "@/client/hud/sky-disc/sky-disc";
import { LevelRewardsButton } from "@/client/hud/level-rewards/level-rewards-button";
import { MinimapButton } from "./minimap-button";
import { SettingsButton } from "@/client/hud/settings/settings-button";

/** Gap between the bar and the minimap's left edge. */
const MINIMAP_GAP = 6;

/** The row of pane discs beside the minimap's top left: the minimap itself while it's shut, the sky (season and time), net stats, music, settings, then level rewards waiting. */
export const TopRightBar = () => {
  const { userSettings, zoom } = useAppContext();
  const scale = isMobile ? 1 : Number(zoom) || 1;
  const right =
    MINI_MAP_MARGIN + (!isMobile && userSettings?.showMinimap ? MINI_MAP_SIZE + MINIMAP_GAP : 0);
  return (
    <Flex
      sx={{
        position: "fixed",
        top: MINI_MAP_MARGIN,
        right,
        transition: `right ${MINI_MAP_OPEN_MS}ms ${MINI_MAP_EASE}`,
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
