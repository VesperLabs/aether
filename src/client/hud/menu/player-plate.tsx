import { memo } from "react";
import type { ThemeUIStyleObject } from "theme-ui";
import { Box, Flex, arePropsEqualWithKeys, resourceToken } from "@/ui";
import type { HudCharacter } from "@/client/hud/app/context";
import { Portrait } from "@/client/hud/status/portrait";
import { Bar } from "@/client/hud/status/stat-bar";
import { Buffs } from "@/client/hud/status/buffs";
import { PIES_OVERHANG, StatPies, statPie } from "@/client/hud/status/stat-pies";
import { Memoized } from "./memoized";
import { TargetRing } from "./target-ring";
import { LevelIcon } from "./level-icon";

/**
 * A small plate's level badge is drawn small, not shrunk, so its lines stay as fine as the big
 * plate's. Its buffs are the big plate's size.
 */
const MINI_LEVEL = { minWidth: 14, lineHeight: "11px", fontSize: "8px", borderRadius: 4 };

/** Between a plate's portrait and its name and bars, in px. */
export const PORTRAIT_GAP = 0;
/** Every plate's name, as the player typed it. */
const NAME = { lineHeight: 1.2 };
/** A small plate's name fades out at its column's edge, rather than widening it. */
const FADING_NAME = {
  overflow: "hidden",
  whiteSpace: "nowrap",
  maskImage: "linear-gradient(to right, #000 calc(100% - 10px), transparent)",
};
/** A small plate's portrait, and a big one's, in px. */
const MINI_PORTRAIT = 28;
const BIG_PORTRAIT = 54;
/** Rows of buffs a small plate shows before cutting the rest off. */
const MINI_BUFF_ROWS = 2;

const UserName = ({
  sx,
  player,
}: {
  player?: Partial<HudCharacter> | null;
  sx?: ThemeUIStyleObject;
}) => {
  return <Box sx={{ ...sx }}>{player?.profile?.userName}</Box>;
};

const BIG_NAME = { fontSize: 1 };
const SMALL_NAME = { fontSize: "9px", ...FADING_NAME };

export const PlayerHud = memo(
  ({
    player,
    isBig,
    portraitVideoStream,
    isNearby = false,
    isSelected = false,
    isAlly = false,
  }: {
    player?: Partial<HudCharacter> | null;
    isBig: boolean;
    portraitVideoStream?: MediaStream | null;
    isNearby?: boolean;
    isSelected?: boolean;
    /** A selected ally is marked in the party's colour, not as a foe. */
    isAlly?: boolean;
  }) => {
    const { stats, profile, equipment, activeItemSlots } = player ?? {};
    const isOffScreen = !player;
    const videoStream = portraitVideoStream ?? null;
    /* A small plate's stats, as pies on its ring: HP, and a party member's MP */
    const pies = [
      statPie.hp(stats?.hp, stats?.maxHp),
      ...(!isNearby && player?.kind === "player" ? [statPie.mp(stats?.mp, stats?.maxMp)] : []),
    ];
    const memoProps = {
      activeItemSlots,
      equipment,
      profile,
      level: player?.stats?.level,
      useVideoPortrait: !!videoStream,
      isSelected,
      isAlly,
    };

    return (
      <Flex
        sx={{
          /* The name and bars almost touch the portrait */
          gap: `${PORTRAIT_GAP}px`,
          position: "relative",
          filter: isOffScreen ? "grayscale(100%)" : "none",
          minWidth: 0,
        }}
      >
        <Box
          sx={{
            position: "relative",
            alignSelf: "flex-start",
            /* Room for the pies hanging below the ring */
            mb: isBig ? 0 : `${PIES_OVERHANG}px`,
          }}
        >
          <Memoized
            as={Portrait}
            player={player}
            videoStream={videoStream}
            muteVideo={isNearby ? false : isBig}
            filteredSlots={["boots", "pants"]}
            size={isBig ? BIG_PORTRAIT : MINI_PORTRAIT}
            /* The render is drawn at 2x: half that lands a small portrait on whole pixels (1x), crisp */
            scale={isBig ? 1 : 0.5}
            topOffset={isBig ? 22 : 10}
            memoProps={memoProps}
          />
          {/* The ring is the portrait and its 1px border each side */}
          {!isBig && <StatPies ringSize={MINI_PORTRAIT + 2} pies={pies} />}
          {isSelected && (
            <TargetRing ringSize={(isBig ? BIG_PORTRAIT : MINI_PORTRAIT) + 2} isAlly={isAlly} />
          )}
        </Box>
        <Flex
          sx={{ flexDirection: "column", gap: "1px", pointerEvents: "all", minWidth: 0, flex: 1 }}
        >
          <Memoized
            as={UserName}
            sx={{ ...NAME, ...(isBig ? BIG_NAME : SMALL_NAME) }}
            player={player}
            memoProps={memoProps}
          />
          {isBig && (
            <Bar
              data-tooltip-content={`HP: ${stats?.hp} / ${stats?.maxHp}`}
              color="red.700"
              max={stats?.maxHp}
              min={stats?.hp}
              showText
              width={100}
              height={12}
            />
          )}
          {/* NPCs never spend mana, so theirs would only sit full */}
          {isBig && player?.kind === "player" && (
            <>
              <Bar
                data-tooltip-content={`MP: ${stats?.mp} / ${stats?.maxMp}`}
                color={resourceToken("mp")}
                max={stats?.maxMp}
                min={stats?.mp}
                showText={isBig}
                width={isBig ? 100 : 50}
                height={isBig ? 12 : 6}
              />
            </>
          )}
          {/* Mobs have no experience to show */}
          {isBig && player?.kind === "player" && (
            <Bar
              data-tooltip-content={`EXP: ${stats?.exp} / ${stats?.maxExp}`}
              color="purple.400"
              max={stats?.maxExp}
              min={stats?.exp}
              height={6}
              showText={false}
            />
          )}
          {/* Right under the name on a small plate, which has no bars between them. Pulled left by the
              empty edge around the buff art (5 of its 32px, so about 4 at 24), so the icons line
              up with the name */}
          <Buffs
            player={player}
            sx={isBig ? { mt: 0 } : { mt: "-2px", ml: "-4px" }}
            wrapRows={isBig ? undefined : MINI_BUFF_ROWS}
          />
        </Flex>
        <Memoized
          as={LevelIcon}
          player={player}
          sx={!isBig ? MINI_LEVEL : {}}
          memoProps={memoProps}
        />
      </Flex>
    );
  },
  arePropsEqualWithKeys([
    "player.stats",
    "player.profile",
    "player.equipment",
    "player.activeItemSlots",
    "player.buffs",
    "portraitVideoStream",
    "isNearby",
    "isSelected",
    "isAlly",
  ]),
);
