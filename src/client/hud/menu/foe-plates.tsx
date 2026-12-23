import { Flex, Text } from "@/ui";
import type { HudCharacter } from "@/client/hud/app/context";
import { FALLEN_MS, type PlateNpc } from "@/client/scenes/npc-plates";
import { PlayerHud } from "./player-plate";
import { TargetablePlate } from "./plate-menu";
import type { SocialPlayer } from "@/client/hud/social/player-row";

/** A foe out of reach is dimmed this much: still read, but plainly not this one. */
const OUT_OF_RANGE_OPACITY = 0.45;

/** One NPC's plate, tappable to target it: dim out of reach, fading out once it falls. */
const NpcPlate = ({
  npc,
  targetId,
  isTargetAlly,
}: {
  npc: PlateNpc;
  targetId?: string;
  isTargetAlly?: boolean;
}) => (
  <TargetablePlate id={npc.id} isSelected={npc.id === targetId} isDisabled={!!npc.isFallen}>
    <Flex
      sx={{
        opacity: npc.isOutOfRange ? OUT_OF_RANGE_OPACITY : 1,
        transition: "opacity .2s steps(2)",
        ...(npc.isFallen && {
          filter: "grayscale(100%)",
          animation: `fallen-plate ${FALLEN_MS}ms steps(4) forwards`,
          "@keyframes fallen-plate": { from: { opacity: 1 }, to: { opacity: 0 } },
        }),
      }}
    >
      <PlayerHud
        player={npc as Partial<HudCharacter>}
        isBig={false}
        isSelected={npc.id === targetId}
        isAlly={isTargetAlly}
      />
    </Flex>
  </TargetablePlate>
);

/**
 * The foes fighting the hero, in the order they joined, then the NPC under the cursor, then how
 * many more are fighting than have plates.
 */
export const FoePlates = ({
  foes,
  hovered,
  moreFoes,
  targetId,
  isTargetAlly,
}: {
  foes: PlateNpc[];
  hovered: PlateNpc | null;
  moreFoes: number;
  targetId?: string;
  isTargetAlly?: boolean;
}) => (
  <>
    {[...foes, ...(hovered ? [hovered] : [])].map((npc) => (
      <NpcPlate npc={npc} targetId={targetId} isTargetAlly={isTargetAlly} key={npc.id} />
    ))}
    {moreFoes > 0 && (
      <Flex sx={{ alignItems: "center", height: 28 }}>
        <Text sx={{ fontSize: "9px", opacity: 0.8 }}>+{moreFoes} more</Text>
      </Flex>
    )}
  </>
);

/** The target's own frame, a big plate beside the hero's: always in the same place. */
export const TargetFrame = ({ npc, other }: { npc: PlateNpc; other?: SocialPlayer }) => (
  <TargetablePlate id={npc.id} isSelected other={other}>
    <PlayerHud player={npc as Partial<HudCharacter>} isBig isSelected isAlly={npc.isAlly} />
  </TargetablePlate>
);
