import type { ReactNode } from "react";
import { memo } from "react";
import type { BuiltItem } from "@/content";
import { ABILITY_SLOTS, BAG_SLOTS, EQUIPMENT_SLOTS, MAX_INVENTORY_ITEMS } from "@/rules/inventory";
import { arePropsEqualWithKeys, Flex } from "@/ui/kit";
import { ItemSlot, SLOT_SIZE, SlotBadge, sameRequirementInputs } from "@/ui/item";
import type { CharacterMenuProps } from "./menu-props";
import { SlotMenu, type MenuSlot } from "./slot-menu";

/* Equipment and abilities draw every slot a character has, empty or not, as the game does. */

/** Slots `0..count-1` filled from a list. */
const listSlots = (count: number, items: (BuiltItem | null)[] = [], icon: string): MenuSlot[] =>
  Array.from({ length: count }, (_, idx) => ({ slotKey: `${idx}`, item: items[idx], icon }));

export const MenuEquipment = memo(
  ({ player, isOpen, setIsOpen, events }: CharacterMenuProps) => (
    <SlotMenu
      title="Equipment"
      icon="./assets/icons/helmet.png"
      isOpen={isOpen}
      onClose={() => setIsOpen(false)}
      location="equipment"
      player={player}
      events={events}
      slots={EQUIPMENT_SLOTS.map((slotKey) => ({
        slotKey,
        item: player?.equipment?.[slotKey] ?? null,
        icon: `./assets/icons/${slotKey}.png`,
      }))}
    />
  ),
  arePropsEqualWithKeys(["isOpen", "player.equipment", "player.activeItemSlots"]),
);

export const MenuAbilities = memo(
  ({
    player,
    isOpen,
    setIsOpen,
    events,
    slotBadge,
    top,
  }: CharacterMenuProps & {
    slotBadge?: (slotKey: string) => ReactNode;
    /** Above the spells: the app's pet slots. */
    top?: ReactNode;
  }) => (
    <SlotMenu
      title="Pets & Abilities"
      top={top}
      icon="./assets/icons/book.png"
      isOpen={isOpen}
      onClose={() => setIsOpen(false)}
      location="abilities"
      player={player}
      events={events}
      slotBadge={slotBadge}
      sx={{ alignItems: "end", flexDirection: "column" }}
      slots={ABILITY_SLOTS.map((slotKey) => ({
        slotKey,
        item: player?.abilities?.[slotKey] ?? null,
        icon: "./assets/icons/book.png",
      }))}
    />
  ),
  arePropsEqualWithKeys([
    "isOpen",
    "player.abilities",
    "player.activeItemSlots",
    "player.stats",
    "player.pets",
  ]),
);

/** The hero's gold, as a badge like the shops' prices beside their slots. */
const GoldDisplay = ({ gold, onClick }: { gold?: number; onClick?: () => void }) => (
  <SlotBadge
    icon="gold"
    tooltipId="hero-gold"
    tooltip={
      onClick ? `You have ${gold || 0} gold. Click to drop some.` : `You have ${gold || 0} gold.`
    }
    onClick={onClick}
  >
    {gold || 0}
  </SlotBadge>
);

/**
 * The bag-only slots, half a slot each, after the gold: inventory indexes after the main ones,
 * so bags never take a slot items could use.
 */
const BagSlots = ({ player, events }: Pick<CharacterMenuProps, "player" | "events">) => (
  <Flex sx={{ gap: 2 }}>
    {Array.from({ length: BAG_SLOTS }, (_, i) => {
      const slotKey = `${MAX_INVENTORY_ITEMS + i}`;
      return (
        <ItemSlot
          key={slotKey}
          size={SLOT_SIZE / 2}
          artScale={1}
          player={player}
          location="inventory"
          slotKey={slotKey}
          icon="./assets/atlas/bag/bag-small-pouch.png"
          item={player?.inventory?.[MAX_INVENTORY_ITEMS + i] ?? null}
          events={events}
        />
      );
    })}
  </Flex>
);

export const MenuInventory = memo(
  ({ player, isOpen, setIsOpen, events, onGoldClick }: CharacterMenuProps) => (
    <SlotMenu
      title="Inventory"
      icon="./assets/icons/bag.png"
      isOpen={isOpen}
      onClose={() => setIsOpen(false)}
      location="inventory"
      player={player}
      events={events}
      slots={listSlots(MAX_INVENTORY_ITEMS, player?.inventory, "./assets/icons/bag.png")}
    >
      <Flex sx={{ mt: 2, gap: 2, alignItems: "center" }}>
        <GoldDisplay
          gold={player?.gold}
          onClick={(player?.gold ?? 0) > 0 ? onGoldClick : undefined}
        />
        <BagSlots player={player} events={events} />
      </Flex>
    </SlotMenu>
  ),
  /* Also when a level up or buff turns items red or usable; not on every tick's hp */
  (prev, next) =>
    arePropsEqualWithKeys(["isOpen", "player.inventory", "player.gold"])(prev, next) &&
    sameRequirementInputs(prev.player, next.player),
);

interface MenuBagProps extends Pick<CharacterMenuProps, "player" | "events"> {
  bagState: string[];
  toggleBagState: (id: string) => void;
}

/** Where a bag sits: the bag slots first, in order, then the main slots. */
const bagRank = (inventory: (BuiltItem | null)[] | undefined, id: string) => {
  const index = inventory?.findIndex((item) => item?.id === id) ?? -1;
  return index >= MAX_INVENTORY_ITEMS ? index - MAX_INVENTORY_ITEMS : index + BAG_SLOTS;
};

/** One menu per open bag, in the order the bags sit in the inventory. */
export const MenuBag = memo(
  ({ bagState, player, toggleBagState, events }: MenuBagProps) =>
    [...(bagState ?? [])]
      .sort((a, b) => bagRank(player?.inventory, a) - bagRank(player?.inventory, b))
      .map((id) => {
        const bag = player?.inventory?.find((item: BuiltItem) => item?.id === id);
        const icon = `./assets/atlas/bag/${bag?.texture}.png`;
        return (
          <SlotMenu
            key={id}
            title={bag?.name}
            icon={icon}
            onClose={() => toggleBagState(id)}
            location="bag"
            bagId={bag?.id}
            player={player}
            events={events}
            slots={listSlots(bag?.space ?? 0, bag?.items, icon)}
          />
        );
      }),
  (prev, next) =>
    arePropsEqualWithKeys(["bagState", "player.inventory"])(prev, next) &&
    sameRequirementInputs(prev.player, next.player),
);
