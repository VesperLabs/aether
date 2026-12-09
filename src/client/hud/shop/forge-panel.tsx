import { useEffect, useRef, useState } from "react";
import { ItemBuilder, PREVIEW_DICE, type BuiltItem } from "@/content";
import {
  breakChance,
  countByKey,
  forgeMaterial,
  forgeOutcomes,
  upgradeCost,
} from "@/rules/inventory";
import { dropPick, dropResult, findOwned, type MoveTo } from "./owned-item";
import { setKeeperPicks } from "./keeper-picks";
import { useAppContext } from "@/client/hud/app/context";
import { BADGE_GAP, Box, Flex, ItemSlot, SlotBadge, Text, type SlotEvents } from "@/ui";

/** Nobody's carried items, before the hero has loaded. */
const NO_ONE = { inventory: [], abilities: {} };

/** How long a preview that may become several pieces shows each, ms. */
const CYCLE_MS = 3000;

/**
 * A keeper's forge: a piece of gear dropped in its slot shows what it becomes one rarity up (a
 * blank mod slot more, its cards kept) and the price. Taking that preview forges it, in place:
 * the slot only points at the hero's piece, which never leaves where it is.
 */
export const ForgePanel = () => {
  const { hero, socket, keeper } = useAppContext();
  const craft = keeper?.services?.forge || "smith";
  const [pick, setPick] = useState<string | null>(null);

  /* Only what this keeper can raise goes in: a smith takes no cloth, a tailor no steel */
  const owner = useRef({ hero, craft });
  useEffect(() => {
    owner.current = { hero, craft };
  });
  useEffect(() => {
    const onPick = (e: WindowEventMap["FORGE_PICK"]) => {
      const { hero, craft } = owner.current;
      const picked = findOwned(hero, e.detail.itemId);
      if (forgeOutcomes(picked, craft).length) setPick(e.detail.itemId);
    };
    window.addEventListener("FORGE_PICK", onPick);
    return () => window.removeEventListener("FORGE_PICK", onPick);
  }, []);

  /* The bags and gear gray what's picked, until the window closes */
  useEffect(() => setKeeperPicks([pick]), [pick]);
  useEffect(() => () => setKeeperPicks([]), []);

  /* A pick that is no longer owned (sold, dropped) empties the slot */
  const item = findOwned(hero, pick);
  /* What it may become: one piece, or from pristine any of several, shown in turn */
  const outcomes = forgeOutcomes(item, craft) as BuiltItem[];
  const [shown, setShown] = useState(0);
  /* It keeps turning, hovered or not: its tooltip turns with it */
  useEffect(() => {
    if (outcomes.length < 2) return;
    const timer = setInterval(() => setShown((i) => i + 1), CYCLE_MS);
    return () => clearInterval(timer);
  }, [outcomes.length]);
  const shownIndex = outcomes.length ? shown % outcomes.length : 0;
  const result = outcomes[shownIndex] ?? null;
  const isOneOfSeveral = outcomes.length > 1;
  const cost = result ? upgradeCost(result) : undefined;
  /* Two of its core material, spent with the gold */
  const material = item && result ? forgeMaterial(item, result) : undefined;
  /* Shown as a stack of what it takes, prefilled: nothing to drag in */
  const materialStack = material
    ? (ItemBuilder.buildItem(PREVIEW_DICE, material.key, material.amount) as BuiltItem | null)
    : null;
  const haveMaterial = material ? countByKey(hero ?? NO_ONE, material.key) : 0;
  const hasMaterial = !material || haveMaterial >= material.amount;
  const hasGold = cost !== undefined && Number(hero?.gold ?? 0) >= cost;
  const canAfford = hasGold && hasMaterial;
  const breakPercent = result ? Math.round(breakChance(result) * 100) : 0;

  /*
   * Slots keep the events they were first drawn with (they only redraw when their item changes),
   * so the events read the pick as it is at the drop, not as it was then.
   */
  const latest = useRef({ hero, item, canAfford });
  useEffect(() => {
    latest.current = { hero, item, canAfford };
  });

  /*
   * Forged, and the slot empties: going up again takes another drag. Dragged out onto a slot, the
   * forged piece then moves there, like any drag; double-clicked, it stays where it is.
   */
  const forge = (to: MoveTo) => {
    const { item, canAfford } = latest.current;
    if (!item?.id || !canAfford) return;
    socket.emit("upgradeItem", { itemId: item.id, to });
    setPick(null);
  };

  /* The rack's rule (see `owned-item.ts`): the pick moves where it is dragged, the result is made */
  const pickEvents: SlotEvents = {
    onDrop: ({ item }, target) => {
      const { letGo, move } = dropPick(item, target, "forge", latest.current.hero);
      if (letGo) setPick(null);
      if (move) socket.emit("moveItem", move);
    },
    onDoubleClick: () => setPick(null),
  };
  const resultEvents: SlotEvents = {
    onDrop: (_place, target) => {
      const to = dropResult(target, "forge");
      if (to !== undefined) forge(to);
    },
    onDoubleClick: () => forge(null),
  };

  return (
    <Flex
      /* A panel of its own: its tab button takes the highlight into it */
      data-pad-panel=""
      sx={{ gap: 2, alignItems: "center", justifyContent: "flex-end" }}
    >
      {/* The price leads, like the shop's restock time, the risk under it */}
      {cost !== undefined && (
        /* Stacked as one column: both badges as wide as the wider, icons and numbers in line */
        <Flex sx={{ flexDirection: "column", alignItems: "stretch", gap: `${BADGE_GAP}px` }}>
          <SlotBadge
            icon="gold"
            tooltipId="forge-cost"
            tooltip={
              hasGold ? `Forging it costs ${cost} gold.` : `You need ${cost} gold to forge it.`
            }
            color={hasGold ? "text" : "danger"}
          >
            {cost}
          </SlotBadge>
          {breakPercent > 0 && (
            <SlotBadge
              icon="skull"
              tooltipId="forge-break"
              tooltip={`A ${breakPercent}% chance it breaks and is lost, cards and all. The gold and materials are spent either way.`}
            >
              {breakPercent}%
            </SlotBadge>
          )}
        </Flex>
      )}
      <ItemSlot
        location="forge"
        slotKey="0"
        icon={craft === "tailor" ? "./assets/icons/gloves.png" : "./assets/icons/axe.png"}
        item={item}
        player={hero}
        events={pickEvents}
      />
      {/* What it takes, prefilled from the bags: empty until a piece is in, a ghost while there
       * aren't enough */}
      <Sign>+</Sign>
      <Box sx={{ opacity: hasMaterial ? 1 : 0.35 }}>
        <ItemSlot
          location="forge-material"
          slotKey="0"
          icon="./assets/icons/pouch.png"
          item={materialStack}
          player={hero}
        />
      </Box>
      <Sign>→</Sign>
      {/* Empty until the pick can go up; then it shows what it becomes, ready to take */}
      <Box sx={{ position: "relative" }}>
        <ItemSlot
          location="forge-result"
          slotKey="result"
          icon="./assets/icons/star.png"
          item={result}
          player={hero}
          events={resultEvents}
          /* Bursts while it can be paid for, inviting you to take it */
          beckons={canAfford}
          tooltipNote={isOneOfSeveral ? `One of ${outcomes.length}, chosen at random.` : undefined}
        />
        {/* Which of the possible pieces this is, in the corner */}
        {isOneOfSeveral && (
          <Text
            sx={{
              position: "absolute",
              top: "-6px",
              right: "-6px",
              px: 1,
              bg: "shadow.30",
              borderRadius: 4,
              fontSize: 0,
              fontWeight: "bold",
              color: "text",
              textShadow: "1px 1px 0 #000",
              pointerEvents: "none",
            }}
          >
            {shownIndex + 1}/{outcomes.length}
          </Text>
        )}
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
