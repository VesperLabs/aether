import React from "react";
import { CHAT_DROP_ATTR, linkItemToChat } from "@/client/hud/chat/chat-links";
import { canSlotMod, isBar, isGem, smeltsInto, type BuiltItem } from "@/content";
import { SELL_DROP_ATTR } from "@/ui/item/sell-drop";
import {
  CONSUMABLES_BASES,
  findBagItemById,
  findEquipmentById,
  findInventoryItemById,
} from "@/rules/inventory";
import type { ClientGameSocket } from "@/network";
import type { DropItem, HudCharacter } from "./context";
import { doubleClickMove } from "./double-click-move";

interface ItemEventDeps {
  hero: HudCharacter | null;
  bagState: Array<string>;
  toggleBagState: (id: string) => void;
  setDropItem: React.Dispatch<React.SetStateAction<DropItem | null>>;
  socket: ClientGameSocket;
}

/** Handlers for items double clicked or dropped somewhere in the HUD. */
export function createItemEventHandlers({
  hero,
  bagState,
  toggleBagState,
  setDropItem,
  socket,
}: ItemEventDeps) {
  function onDoubleClickItem(e: WindowEventMap["HERO_DOUBLE_CLICK_ITEM"]) {
    const { item, location } = e.detail;
    /* Balls are aimed: a double-click equips them (doubleClickMove), never throws one */
    const isConsumable = CONSUMABLES_BASES.includes(item?.base);

    /* Gear and spells move to an open slot: on from the bags, off when equipped */
    const move = hero?.state?.isDead ? null : doubleClickMove(hero, e.detail);
    /* Buying a stack asks how many first, the same as dragging it out of the shop */
    if (move && location === "shop" && item?.slot === "stackable") {
      const { slotKey, bagId } = e.detail;
      const dataset = { location: move.to.location, slotKey: String(move.to.slot) };
      return setDropItem({ ...item, location, action: "SHOP_BUY_AMOUNT", slotKey, bagId, dataset });
    }
    if (move) return socket.emit("moveItem", move);

    if (!["inventory", "abilities", "bag"].includes(location)) return;
    /* If it is food we are trying to consume it */
    if (isConsumable) {
      window.dispatchEvent(
        new CustomEvent("HERO_USE_ITEM", {
          detail: { item, location },
        }),
      );
    }
    /* If it is a bag, we open it */
    if (item?.base === "bag") {
      toggleBagState(item?.id);
    }
  }

  function onDropItem(e: WindowEventMap["HERO_DROP_ITEM"]) {
    const { location, bagId, slotKey, item } = e.detail;
    const target = e.detail.target as HTMLElement | null;
    const { nodeName } = target ?? ({} as Partial<HTMLElement>);
    /* The slot under the pointer, even when it lands on the slot's icon or a hotbar button's */
    const slot = target?.closest<HTMLElement>("[data-location][data-slot-key]");
    const dataset = slot?.dataset ?? target?.dataset;
    /* Anywhere -> Chat box: links it, the same as cmd/ctrl-clicking */
    if (target?.closest(`[${CHAT_DROP_ATTR}]`)) {
      if (location !== "shop") linkItemToChat(item);
      return;
    }
    if (hero?.state?.isDead) return;
    /* Not moving an item anywhere. (Same slot) */
    if (dataset?.location === location && dataset?.slotKey === slotKey && dataset.bagId === bagId) {
      return;
    }
    /* Carried spell -> Spellcraft slot: only picks it, it stays where it is until merged */
    if (dataset?.location === "spellcraft") {
      if (
        ["inventory", "bag", "abilities"].includes(location) &&
        item?.type === "spell" &&
        item.id
      ) {
        window.dispatchEvent(
          new CustomEvent("SPELLCRAFT_PICK", {
            detail: { slot: Number(dataset.slotKey), itemId: item.id },
          }),
        );
      }
      return;
    }
    /* Carried or worn gear -> Forge slot: only picks it, it stays where it is until forged */
    if (dataset?.location === "forge") {
      if (["inventory", "bag", "equipment"].includes(location) && item?.mods?.length && item.id) {
        window.dispatchEvent(new CustomEvent("FORGE_PICK", { detail: { itemId: item.id } }));
      }
      return;
    }
    /* Carried ore -> Smelt slot: asks how much (a stack of one goes straight in). It only picks
     * it; the ore stays where it is until smelted */
    if (dataset?.location === "smelt") {
      if (["inventory", "bag"].includes(location) && smeltsInto(item?.key) && item.id) {
        if (item.amount > 1)
          return setDropItem({ ...item, location, bagId, action: "SMELT_AMOUNT" });
        window.dispatchEvent(
          new CustomEvent("SMELT_PICK", { detail: { itemId: item.id, amount: 1 } }),
        );
      }
      return;
    }
    /* A carried bar or gem -> its Jeweller slot: only picks it; it stays where it is until used */
    if (dataset?.location === "jewel-bar" || dataset?.location === "jewel-gem") {
      const slot = dataset.location === "jewel-bar" ? "bar" : "gem";
      const fits = slot === "bar" ? isBar(item?.key) : isGem(item?.key);
      if (["inventory", "bag"].includes(location) && fits && item.id) {
        window.dispatchEvent(new CustomEvent("JEWEL_PICK", { detail: { slot, itemId: item.id } }));
      }
      return;
    }
    /* Anywhere -> Ground */
    if (nodeName == "CANVAS" && location !== "shop") {
      if (item?.amount > 1) {
        /* If more than 1, open up the drop modal */
        return setDropItem({ ...item, location, bagId, action: "DROP" });
      } else {
        if (["set", "rare", "pristine", "unique"]?.includes(item?.rarity)) {
          return setDropItem({ ...item, location, bagId, action: "DROP_CONFIRM" });
        }
        if (["bag"]?.includes(item?.base)) {
          /* Close open bag */
          if (bagState?.find?.((id) => id === item?.id)) {
            toggleBagState(item?.id);
          }
          return setDropItem({ ...item, location, bagId, action: "DROP_CONFIRM" });
        }
        return socket.emit("dropItem", { item: { ...item }, bagId, location });
      }
    }
    /* Anywhere -> Shop, only while it is open: the keeper's other tabs take drops of their own */
    if (target?.closest(`[${SELL_DROP_ATTR}]`)) {
      if (item?.amount > 1) {
        /* If more than 1, open up the drop modal */
        return setDropItem({ ...item, location, bagId, action: "SHOP_SELL_AMOUNT", slotKey });
      } else {
        if (
          ["set", "rare", "pristine", "unique"]?.includes(item?.rarity) ||
          ["bag"]?.includes(item?.base)
        ) {
          /* Close open bag */
          if (bagState?.find?.((id) => id === item?.id)) {
            toggleBagState(item?.id);
          }
          return setDropItem({
            ...item,
            location,
            action: "SHOP_SELL_CONFIRM",
            slotKey,
            bagId,
          });
        } else {
          // so that we can play the sell sound
          if (location !== "shop") {
            window.dispatchEvent(
              new CustomEvent("AUDIO_ITEM_SELL", {
                detail: item,
              }),
            );
          }
          return socket.emit("moveItem", {
            to: {
              location: "shop",
            },
            from: { bagId, slot: slotKey, location },
          });
        }
      }
    }
    /* Anywhere -> Anywhere */
    if (dataset?.slotKey) {
      if (location === "shop") {
        if (item?.slot === "stackable") {
          return setDropItem({
            ...item,
            location,
            action: "SHOP_BUY_AMOUNT",
            slotKey,
            bagId,
            dataset,
          });
        }
      }
      /* A card on gear it fits: socketing uses the card up for good, so confirm first */
      const gear = socketTarget(hero, item, dataset);
      if (gear) {
        return setDropItem({
          ...item,
          location,
          action: "SOCKET_CONFIRM",
          slotKey,
          bagId,
          dataset,
          gear,
        });
      }
      /* Dragging directly on to a bag */
      if (item?.base !== "bag" && dataset?.base === "bag") {
        return socket.emit("moveItem", {
          to: {
            bagId: dataset?.id, //if we have a bag
            slot: null,
            location: "bag",
          },
          from: { bagId, slot: slotKey, location },
        });
      }
      return socket.emit("moveItem", {
        to: {
          bagId: dataset?.bagId, //if we have a bag
          slot: dataset?.slotKey,
          location: dataset?.location,
        },
        from: { bagId, slot: slotKey, location },
      });
    }
  }

  return { onDoubleClickItem, onDropItem };
}

/** The gear a card dropped on `dataset`'s slot would socket into, if it has room and fits. */
function socketTarget(
  hero: HudCharacter | null,
  card: BuiltItem,
  dataset: DOMStringMap,
): BuiltItem | null {
  if (card?.base !== "card" || !dataset.openMods) return null;
  if (!canSlotMod(card.mod ?? "", dataset.itemType ?? "")) return null;
  const id = dataset.id;
  const gear =
    findEquipmentById(hero?.equipment, id).item ??
    findInventoryItemById(hero?.inventory, id) ??
    findBagItemById(hero?.inventory, id).item;
  return (gear as BuiltItem | null) ?? null;
}
