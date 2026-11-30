import type { BuiltItem } from "@/content";
import {
  findAbilityById,
  findBagItemById,
  findEquipmentById,
  findInventoryItemById,
} from "@/rules/inventory";
import type { HudCharacter } from "@/client/hud/app/context";

/*
 * The hero's own items, for a keeper's slots that only point at them (spellcraft, the forge):
 * finding one by id, where it is as a move's `from`, where a drag let go as its `to`, and the one
 * rule every keeper's rack follows when its slots are dragged or double-clicked.
 */

type Identified = { id?: string } | null | undefined;

/** The hero's item with this id: loose, in a bag, on the ability bar, or worn. */
export const findOwned = (hero: HudCharacter | null, id: string | null) =>
  id
    ? ((findInventoryItemById(hero?.inventory, id) ??
        findBagItemById(hero?.inventory, id).item ??
        findAbilityById(hero?.abilities, id).item ??
        findEquipmentById(hero?.equipment, id).item) as BuiltItem | null)
    : null;

/** Where the hero keeps the item with this id, as a move's `from`. */
function whereIs(hero: HudCharacter | null, id: string) {
  const index = hero?.inventory?.findIndex((item: Identified) => item?.id === id) ?? -1;
  if (index !== -1) return { location: "inventory", slot: index };
  for (const bag of hero?.inventory ?? []) {
    const slot = bag?.items?.findIndex((item: Identified) => item?.id === id) ?? -1;
    if (slot !== -1) return { location: "bag", slot, bagId: bag?.id };
  }
  const ability = findAbilityById(hero?.abilities, id).slotName;
  if (ability !== null) return { location: "abilities", slot: ability };
  const worn = findEquipmentById(hero?.equipment, id).slotName;
  return worn === null ? null : { location: "equipment", slot: worn };
}

/** The slot under a drop, as a move's `to`, unless it is one of the keeper's own (`ownPrefix`). */
function dropSlot(target: Element | null | undefined, ownPrefix: string) {
  const slot = target?.closest<HTMLElement>("[data-location][data-slot-key]")?.dataset;
  if (!slot || slot.location?.startsWith(ownPrefix)) return null;
  return { location: slot.location, slot: slot.slotKey, bagId: slot.bagId };
}

/** Where a made item was dropped: one of the hero's slots, or none (made in place). */
export type MoveTo = ReturnType<typeof dropSlot>;

const isOwnSlot = (target: Element | null, ownPrefix: string) =>
  !!target?.closest(`[data-location^='${ownPrefix}']`);

/*
 * The one rule every keeper's rack follows (spellcraft, the forge). Its slots only point at the
 * hero's items, so:
 * - A pick slot (what goes in) dragged out lets go, and the item moves where it was dropped, like
 *   any drag; double-clicked, it only lets go.
 * - A result slot (what comes out) dragged out is made, and lands where it was dropped if that slot
 *   is free (the server places it); double-clicked, it is made where the hero's piece is.
 * Dropped on the keeper's own slots, neither does anything.
 */

/**
 * A pick slot's item was dragged out to `target`: whether to let go of it, and the move that puts
 * the item where it was dropped, if it was dropped on one of the hero's slots.
 */
export function dropPick(
  item: { id?: string } | null | undefined,
  target: Element | null,
  ownPrefix: string,
  hero: HudCharacter | null,
) {
  if (isOwnSlot(target, ownPrefix)) return { letGo: false, move: null };
  const from = item?.id ? whereIs(hero, item.id) : null;
  const to = dropSlot(target, ownPrefix);
  return { letGo: true, move: from && to ? { from, to } : null };
}

/** A result slot was dragged out to `target`: where to make it, or `undefined` to do nothing. */
export function dropResult(target: Element | null, ownPrefix: string): MoveTo | undefined {
  return isOwnSlot(target, ownPrefix) ? undefined : dropSlot(target, ownPrefix);
}
