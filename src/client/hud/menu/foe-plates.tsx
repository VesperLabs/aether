import { Flex, Text } from "@/ui";
import type { HudCharacter } from "@/client/hud/app/context";
import { FALLEN_MS, type PlateNpc } from "@/client/scenes/npc-plates";
import { PlayerHud } from "./player-plate";

/** A foe out of reach is dimmed this much: still read, but plainly not this one. */
const OUT_OF_RANGE_OPACITY = 0.45;

/** Tapping a plate targets its NPC, as clicking it in the world does; again lets it go. */
const target = (id: string) =>
  window.dispatchEvent(new CustomEvent("HERO_TARGET_NPC", { detail: id }));

/** One NPC's plate, tappable to target it: dim out of reach, fading out once it falls. */
const NpcPlate = ({ npc, targetId }: { npc: PlateNpc; targetId?: string }) => (
  <Flex
    onClick={() => !npc.isFallen && target(npc.id)}
    sx={{
      pointerEvents: "all",
      cursor: npc.isFallen ? "default" : "pointer",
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
    />
  </Flex>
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
}: {
  foes: PlateNpc[];
  hovered: PlateNpc | null;
  moreFoes: number;
  targetId?: string;
}) => (
  <>
    {[...foes, ...(hovered ? [hovered] : [])].map((npc) => (
      <NpcPlate npc={npc} targetId={targetId} key={npc.id} />
    ))}
    {moreFoes > 0 && (
      <Flex sx={{ alignItems: "center", height: 28 }}>
        <Text sx={{ fontSize: "9px", opacity: 0.8 }}>+{moreFoes} more</Text>
      </Flex>
    )}
  </>
);

/** The target's own frame, a big plate beside the hero's: always in the same place. */
export const TargetFrame = ({ npc }: { npc: PlateNpc }) => (
  <Flex onClick={() => target(npc.id)} sx={{ pointerEvents: "all", cursor: "pointer" }}>
    <PlayerHud player={npc as Partial<HudCharacter>} isBig isSelected />
  </Flex>
);
