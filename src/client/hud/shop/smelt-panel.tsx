import { useEffect, useRef, useState } from "react";
import { ItemBuilder, ORE_PER_INGOT, PREVIEW_DICE, type BuiltItem } from "@/content";
import { planSmelt } from "@/rules/inventory";
import { dropPick, dropResult, findOwned } from "./owned-item";
import { setKeeperPicks } from "./keeper-picks";
import { useAppContext } from "@/client/hud/app/context";
import { Box, Flex, ItemSlot, Text, type SlotEvents } from "@/ui";
import { BADGE_GAP, KeeperBadge } from "./keeper-badge";

/**
 * A keeper's smelter: ore dragged onto its slot shows the ingots it makes, what it takes (ore per
 * ingot, gold) and whether there's enough. Taking the ingots smelts all of that ore the hero
 * carries that the gold pays for; an odd one is left over. The slot only points at the hero's
 * stack, which never leaves where it is.
 */
export const SmeltPanel = () => {
  const { hero, socket } = useAppContext();
  const [pick, setPick] = useState<string | null>(null);

  useEffect(() => {
    const onPick = (e: WindowEventMap["SMELT_PICK"]) => setPick(e.detail.itemId);
    window.addEventListener("SMELT_PICK", onPick);
    return () => window.removeEventListener("SMELT_PICK", onPick);
  }, []);

  /* The bags gray what's picked, until the window closes */
  useEffect(() => setKeeperPicks([pick]), [pick]);
  useEffect(() => () => setKeeperPicks([]), []);

  /* A pick that is no longer owned (sold, smelted away) empties the slot */
  const ore = findOwned(hero, pick);
  const carried = { inventory: hero?.inventory ?? [], abilities: hero?.abilities ?? {} };
  const plan = ore?.key
    ? planSmelt({ ...carried, gold: Number(hero?.gold ?? 0) }, ore.key)
    : undefined;
  const hasOre = !!plan && plan.possible > 0;
  const canSmelt = !!plan && plan.ingots > 0;
  /* What it makes: as many as the gold pays for, else what the ore alone would, grayed */
  const makes = plan ? plan.ingots || plan.possible || 1 : 0;
  const ingot = plan
    ? (ItemBuilder.buildItem(PREVIEW_DICE, plan.ingotKey, makes) as BuiltItem | null)
    : null;
  /* The ingot this ore makes, drawn on the ratio badge and as the empty result's ghost */
  const ingotArt = ingot ? `./assets/atlas/stackable/${ingot.texture}.png` : undefined;
  const cost = plan ? makes * plan.pricePerIngot : undefined;
  const hasGold = !!plan && plan.ingots >= Math.min(makes, plan.possible || 1);

  const latest = useRef({ hero, ore, canSmelt });
  useEffect(() => {
    latest.current = { hero, ore, canSmelt };
  });

  const smelt = () => {
    const { ore, canSmelt } = latest.current;
    if (!ore?.key || !canSmelt) return;
    socket.emit("smeltOre", { oreKey: ore.key });
  };

  const pickEvents: SlotEvents = {
    onDrop: ({ item }, target) => {
      const { letGo, move } = dropPick(item, target, "smelt", latest.current.hero);
      if (letGo) setPick(null);
      if (move) socket.emit("moveItem", move);
    },
    onDoubleClick: () => setPick(null),
  };
  const resultEvents: SlotEvents = {
    onDrop: (_place, target) => {
      if (dropResult(target, "smelt") !== undefined) smelt();
    },
    onDoubleClick: smelt,
  };

  return (
    <Flex data-pad-panel="" sx={{ gap: 2, alignItems: "center", justifyContent: "flex-end" }}>
      {plan && (
        <Flex sx={{ flexDirection: "column", alignItems: "stretch", gap: `${BADGE_GAP}px` }}>
          <KeeperBadge
            icon="ingot"
            iconSrc={ingotArt}
            tooltipId="smelt-ratio"
            tooltip={
              hasOre
                ? `${ORE_PER_INGOT} ore make one ingot.`
                : `You need ${ORE_PER_INGOT} ${ore?.name} to make an ingot.`
            }
            color={hasOre ? "text" : "danger"}
          >
            {ORE_PER_INGOT}:1
          </KeeperBadge>
          <KeeperBadge
            icon="gold"
            tooltipId="smelt-cost"
            tooltip={
              hasGold
                ? `Smelting costs ${cost} gold, ${plan.pricePerIngot} an ingot.`
                : `You need ${plan.pricePerIngot} gold an ingot.`
            }
            color={hasGold ? "text" : "danger"}
          >
            {cost}
          </KeeperBadge>
        </Flex>
      )}
      <ItemSlot
        location="smelt"
        slotKey="0"
        icon="./assets/icons/ore.png"
        item={ore}
        player={hero}
        events={pickEvents}
      />
      <Sign>→</Sign>
      {/* Empty until ore is in; grayed while there isn't enough ore or gold */}
      <Box sx={{ opacity: !plan || canSmelt ? 1 : 0.35 }}>
        <ItemSlot
          location="smelt-result"
          slotKey="result"
          icon={ingotArt ?? "./assets/icons/ingot.png"}
          item={ingot}
          player={hero}
          events={resultEvents}
          beckons={canSmelt}
        />
      </Box>
    </Flex>
  );
};

/** The `→` between the slots. */
const Sign = ({ children }: { children: string }) => (
  <Text sx={{ color: "gray.400", fontWeight: "bold", textShadow: "1px 1px 0 #000" }}>
    {children}
  </Text>
);
