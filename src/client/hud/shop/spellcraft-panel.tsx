import { Fragment, useEffect, useRef, useState } from "react";
import { ItemBuilder, PREVIEW_DICE, type BuiltItem } from "@/content";
import { nextSpellTier } from "@/rules/inventory";
import { dropPick, dropResult, findOwned, type MoveTo } from "./owned-item";
import { setKeeperPicks } from "./keeper-picks";
import { useAppContext } from "@/client/hud/app/context";
import { Flex, ItemSlot, Text, type SlotEvents } from "@/ui";

/**
 * A keeper's spellcraft: two copies of a spell dropped in its two slots merge into one of the next
 * tier. The slots only point at the player's spells; the server takes them when they merge.
 */
/** Shown only while its tab is open: closing it lets go of both picks. */
export const SpellcraftPanel = () => {
  const { hero, socket } = useAppContext();
  const [picks, setPicks] = useState<[string | null, string | null]>([null, null]);

  useEffect(() => {
    const onPick = (e: WindowEventMap["SPELLCRAFT_PICK"]) => {
      const { slot, itemId } = e.detail;
      setPicks((prev) => {
        const next: [string | null, string | null] = [...prev];
        /* One spell can't fill both slots: picking it again moves it */
        const other = slot === 0 ? 1 : 0;
        if (next[other] === itemId) next[other] = null;
        next[slot] = itemId;
        return next;
      });
    };
    window.addEventListener("SPELLCRAFT_PICK", onPick);
    return () => window.removeEventListener("SPELLCRAFT_PICK", onPick);
  }, []);

  /* The bags and spell bar gray what's picked, until the window closes */
  useEffect(() => setKeeperPicks(picks), [picks]);
  useEffect(() => () => setKeeperPicks([]), []);

  /* A pick that is no longer carried (merged, sold, dropped) empties its slot */
  const items = picks.map((id) => findOwned(hero, id));
  const [first, second] = items;
  const nextKey =
    first && second && first.key === second.key ? nextSpellTier(first.key) : undefined;
  /* What the two will make, shown before merging so a filled pair is plain to see */
  const result = nextKey
    ? (ItemBuilder.buildItem(PREVIEW_DICE, nextKey) as BuiltItem | null)
    : null;

  /*
   * Slots keep the events they were first drawn with (they only redraw when their item changes),
   * so the events read the hero and the picks as they are at the drop, not as they were then.
   */
  const latest = useRef({ hero, picks, first, second, nextKey });
  useEffect(() => {
    latest.current = { hero, picks, first, second, nextKey };
  });

  /** `to` is where the new spell was dropped, if it was dragged out. */
  const merge = (to: MoveTo) => {
    const { first, second, nextKey } = latest.current;
    if (!first?.id || !second?.id || !nextKey) return;
    socket.emit("mergeSpells", { itemIds: [first.id, second.id], to });
    setPicks([null, null]);
  };

  /* The rack's rule (see `owned-item.ts`): a pick moves where it is dragged, the result is made */
  const pickEvents = (slot: number): SlotEvents => {
    const clear = () => setPicks((prev) => prev.with(slot, null) as [string | null, string | null]);
    return {
      onDrop: ({ item }, target) => {
        const { letGo, move } = dropPick(item, target, "spellcraft", latest.current.hero);
        if (letGo) clear();
        if (move) socket.emit("moveItem", move);
      },
      onDoubleClick: clear,
    };
  };
  const resultEvents: SlotEvents = {
    onDrop: (_place, target) => {
      const to = dropResult(target, "spellcraft");
      if (to !== undefined) merge(to);
    },
    onDoubleClick: () => merge(null),
  };

  return (
    <Flex
      /* A panel of its own: its tab button takes the highlight into it */
      data-pad-panel=""
      sx={{ gap: 2, alignItems: "center", justifyContent: "flex-end" }}
    >
      {items.map((item, slot) => (
        <Fragment key={slot}>
          {slot > 0 && <Sign>+</Sign>}
          <ItemSlot
            location="spellcraft"
            slotKey={`${slot}`}
            icon="./assets/icons/book.png"
            item={item}
            player={hero}
            events={pickEvents(slot)}
          />
        </Fragment>
      ))}
      <Sign>→</Sign>
      {/* Empty until the two make something; then it shows what, ready to take */}
      <ItemSlot
        location="spellcraft-result"
        slotKey="result"
        icon="./assets/icons/star.png"
        item={result}
        player={hero}
        events={resultEvents}
        /* Bursts while ready, inviting you to drag it out */
        beckons={!!result}
      />
    </Flex>
  );
};

/** The `+` and `→` between the slots. */
const Sign = ({ children }: { children: string }) => (
  <Text sx={{ color: "gray.400", fontWeight: "bold", textShadow: "1px 1px 0 #000" }}>
    {children}
  </Text>
);
