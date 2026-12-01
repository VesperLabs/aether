import { useEffect, useRef, useState } from "react";
import { ItemBuilder, PREVIEW_DICE, type BuiltItem, type JewelKind } from "@/content";
import { planJewel } from "@/rules/inventory";
import { dropPick, dropResult, findOwned, type MoveTo } from "./owned-item";
import { setKeeperPicks } from "./keeper-picks";
import { useAppContext } from "@/client/hud/app/context";
import { Box, Flex, ItemSlot, Text, type SlotEvents } from "@/ui";
import { KeeperBadge } from "./keeper-badge";

type Picks = { bar: string | null; gem: string | null };

/**
 * A jeweller's bench: a bar and (if any) a gem dragged onto its slots, the ring or
 * amulet tab says which it makes, show the piece they make and its price. Taking the piece makes it, using one
 * bar and one gem. The slots only point at the hero's stacks, which never leave where they are.
 */
export const JewelPanel = ({ kind }: { kind: JewelKind }) => {
  const { hero, socket } = useAppContext();
  const [picks, setPicks] = useState<Picks>({ bar: null, gem: null });

  useEffect(() => {
    const onPick = (e: WindowEventMap["JEWEL_PICK"]) =>
      setPicks((now) => ({ ...now, [e.detail.slot]: e.detail.itemId }));
    window.addEventListener("JEWEL_PICK", onPick);
    return () => window.removeEventListener("JEWEL_PICK", onPick);
  }, []);

  /* The bags gray what's picked, until the window closes */
  useEffect(() => setKeeperPicks([picks.bar, picks.gem]), [picks]);
  useEffect(() => () => setKeeperPicks([]), []);

  /* A pick no longer owned (sold, used up) empties its slot */
  const bar = findOwned(hero, picks.bar);
  const gem = findOwned(hero, picks.gem);
  const carried = { inventory: hero?.inventory ?? [], abilities: hero?.abilities ?? {} };
  const order = bar?.key ? { kind, barKey: bar.key, gemKey: gem?.key ?? null } : undefined;
  const plan = order ? planJewel({ ...carried, gold: Number(hero?.gold ?? 0) }, order) : undefined;
  const canMake = !!plan && plan.hasBar && plan.hasGem && plan.hasGold;
  const piece = plan
    ? (ItemBuilder.buildItem(PREVIEW_DICE, plan.itemKey) as BuiltItem | null)
    : null;
  /* One of each goes in */
  const one = (item: BuiltItem | null) => (item ? ({ ...item, amount: 1 } as BuiltItem) : null);

  const latest = useRef({ hero, order, canMake });
  useEffect(() => {
    latest.current = { hero, order, canMake };
  });

  /* Made, and the slots stay: another takes the next bar and gem */
  const make = (to: MoveTo) => {
    const { order, canMake } = latest.current;
    if (!order || !canMake) return;
    socket.emit("craftJewel", { ...order, to });
  };

  const pickEvents = (slot: keyof Picks): SlotEvents => ({
    onDrop: ({ item }, target) => {
      const { letGo, move } = dropPick(item, target, "jewel", latest.current.hero);
      if (letGo) setPicks((now) => ({ ...now, [slot]: null }));
      if (move) socket.emit("moveItem", move);
    },
    onDoubleClick: () => setPicks((now) => ({ ...now, [slot]: null })),
  });
  const resultEvents: SlotEvents = {
    onDrop: (_place, target) => {
      const to = dropResult(target, "jewel");
      if (to !== undefined) make(to);
    },
    onDoubleClick: () => make(null),
  };

  return (
    <Flex data-pad-panel="" sx={{ gap: 2, alignItems: "center", justifyContent: "flex-end" }}>
      {plan && (
        <KeeperBadge
          icon="gold"
          tooltipId="jewel-cost"
          tooltip={
            plan.hasGold ? `Making it costs ${plan.cost} gold.` : `You need ${plan.cost} gold.`
          }
          color={plan.hasGold ? "text" : "danger"}
        >
          {plan.cost}
        </KeeperBadge>
      )}
      <ItemSlot
        location="jewel-bar"
        slotKey="0"
        icon="./assets/icons/ingot.png"
        item={one(bar)}
        player={hero}
        events={pickEvents("bar")}
      />
      <Sign>+</Sign>
      <ItemSlot
        location="jewel-gem"
        slotKey="0"
        icon="./assets/icons/gem.png"
        item={one(gem)}
        player={hero}
        events={pickEvents("gem")}
      />
      <Sign>→</Sign>
      {/* Empty until a bar is in; grayed while something is missing */}
      <Box sx={{ opacity: !plan || canMake ? 1 : 0.35 }}>
        <ItemSlot
          location="jewel-result"
          slotKey="result"
          icon={`./assets/icons/${kind === "ring" ? "ring1" : "amulet"}.png`}
          item={piece}
          player={hero}
          events={resultEvents}
          beckons={canMake}
        />
      </Box>
    </Flex>
  );
};

/** The signs between the slots. */
const Sign = ({ children }: { children: string }) => (
  <Text sx={{ color: "gray.400", fontWeight: "bold", textShadow: "1px 1px 0 #000" }}>
    {children}
  </Text>
);
