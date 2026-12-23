import { Flex, Text } from "@/ui";
import type { HudCharacter } from "@/client/hud/app/context";
import { FALLEN_MS, type PlateNpc, type TargetTone } from "@/client/scenes/npc-plates";
import { PlayerHud } from "./player-plate";
import { TargetablePlate } from "./plate-menu";
import type { SocialPlayer } from "@/client/hud/social/player-row";

/** A foe out of reach is dimmed this much: still read, but plainly not this one. */
const OUT_OF_RANGE_OPACITY = 0.45;

/** One NPC's plate, tappable to target it: dim out of reach, fading out once it falls. */
const NpcPlate = ({
  npc,
  targetId,
  targetTone,
}: {
  npc: PlateNpc;
  targetId?: string;
  targetTone?: TargetTone;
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
        targetTone={targetTone}
      />
    </Flex>
  </TargetablePlate>
);

/** The foes fighting the hero, in the order they joined, then how many more have no plate. */
export const FoePlates = ({
  foes,
  moreFoes,
  targetId,
  targetTone,
}: {
  foes: PlateNpc[];
  moreFoes: number;
  targetId?: string;
  targetTone?: TargetTone;
}) => (
  <>
    {foes.map((npc) => (
      <NpcPlate npc={npc} targetId={targetId} targetTone={targetTone} key={npc.id} />
    ))}
    {moreFoes > 0 && (
      <Flex sx={{ alignItems: "center", height: 28 }}>
        <Text sx={{ fontSize: "9px", opacity: 0.8 }}>+{moreFoes} more</Text>
      </Flex>
    )}
  </>
);

/** The target's own frame (or, with none, the hovered NPC's), a big plate beside the hero's. */
export const TargetFrame = ({
  npc,
  other,
  isSelected = true,
}: {
  npc: PlateNpc;
  other?: SocialPlayer;
  /** False while it only shows the NPC under the cursor, with nothing targeted. */
  isSelected?: boolean;
}) => (
  <TargetablePlate id={npc.id} isSelected={isSelected} other={other} hasMenu>
    {/* Being in this frame already marks the target: its brackets stay on its small plate only */}
    <PlayerHud player={npc as Partial<HudCharacter>} isBig />
  </TargetablePlate>
);
