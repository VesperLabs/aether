import { Flex, isMobile } from "@/ui";
import { MINI_MAP_MARGIN } from "@/client/views/minimap-size";
import { useAppContext } from "@/client/hud/app/context";
import { MusicPlayer } from "@/client/hud/music/music-player";
import { NetStatsButton } from "@/client/hud/net-stats/net-stats-button";
import { SkyDisc } from "@/client/hud/sky-disc/sky-disc";
import { LevelRewardsButton } from "@/client/hud/level-rewards/level-rewards-button";
import { SettingsButton } from "@/client/hud/settings/settings-button";

/** The column of pane discs down the screen's right edge, right of the minimap: the sky (season and time), net stats, music, settings, then level rewards waiting. Each opens into its pane leftward. */
export const TopRightBar = () => {
  const { zoom } = useAppContext();
  const scale = isMobile ? 1 : Number(zoom) || 1;
  return (
    <Flex
      sx={{
        position: "fixed",
        top: MINI_MAP_MARGIN,
        right: MINI_MAP_MARGIN,
        transform: `scale(${scale})`,
        transformOrigin: "top right",
        /* Under the menus, which open over it */
        zIndex: "minimap",
        flexDirection: "column",
        alignItems: "flex-end",
        gap: "4px",
        pointerEvents: "none",
      }}
    >
      <SkyDisc />
      <NetStatsButton isBeside />
      <MusicPlayer />
      <SettingsButton />
      <LevelRewardsButton />
    </Flex>
  );
};
