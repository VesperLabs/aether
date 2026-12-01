import {
  coreMaterial,
  forgeCraftOf,
  getCatalogItem,
  ITEM_CATALOG,
  ItemBuilder,
  PREVIEW_DICE,
  salvageMaterial,
  takesSlots,
  type CatalogItem,
  type ForgeCraft,
} from "@/content";
import { addInventoryItem, updateBagItemAtId, updateInventoryItemAtId } from "./edit";
import { findBagItemById, findEquipmentById, findInventoryItemById } from "./lookup";
import { withSlot } from "./slots";
import { placeAt } from "./place-at";
import { takeByKey } from "./take-by-key";
import type { InventoryItem, InventoryState, MoveEndpoint } from "./types";

/**
 * The forge raises gear one rarity at a time, a blank mod slot each, up to pristine (4 slots).
 * Past that, a piece whose family has a unique or set item at its tier becomes one of those.
 */
const UPGRADE_MAX_SLOTS = 4;

/** An upgrade costs this many times what the upgraded piece sells for. */
const UPGRADE_PRICE_TIMES = 4;

/**
 * The uniques and set pieces of `base`'s family at its tier: what a pristine piece can become.
 * Exclusive ones (quest rewards, keepsakes) are never forged.
 */
function specialVersions(base: CatalogItem): CatalogItem[] {
  return Object.values(ITEM_CATALOG).filter(
    (item) =>
      item.base === base.base &&
      item.tier === base.tier &&
      !item.exclusive &&
      (item.rarity === "unique" || item.rarity === "set"),
  );
}

/**
 * Everything `item` may become one rarity up, its cards kept and its id the same: one more blank
 * slot, or from pristine any of the unique or set pieces of its family and tier. Empty for
 * anything the forge can't raise: not gear that takes slots, not of `craft` (a smith's or a
 * tailor's), or pristine with no such piece.
 */
export function forgeOutcomes(
  item: InventoryItem | null | undefined,
  craft: ForgeCraft = "smith",
): InventoryItem[] {
  const base = item?.key ? getCatalogItem(item.key) : undefined;
  if (!item || !base || !takesSlots(base) || forgeCraftOf(base) !== craft) return [];
  const mods: (string | null)[] = item.mods ?? [];
  const finish = (built: InventoryItem | null, next: (string | null)[]) => {
    if (!built) return [];
    const forged = next.some(Boolean) ? ItemBuilder.withMods(built, next) : built;
    return [{ ...forged, id: item.id } as InventoryItem];
  };
  if (mods.length < UPGRADE_MAX_SLOTS) {
    const built = ItemBuilder.buildItem(PREVIEW_DICE, { key: base.key, slots: mods.length + 1 });
    return finish(built as InventoryItem | null, [...mods, null]);
  }
  return specialVersions(base).flatMap((version) =>
    finish(ItemBuilder.buildItem(PREVIEW_DICE, version.key) as InventoryItem | null, mods),
  );
}

/** What `item` becomes one rarity up: `pick` (0 to 1) chooses when it may become several. */
export function upgradedItem(
  item: InventoryItem | null | undefined,
  pick = 0,
  craft: ForgeCraft = "smith",
): InventoryItem | null {
  const outcomes = forgeOutcomes(item, craft);
  if (!outcomes.length) return null;
  return outcomes[Math.min(outcomes.length - 1, Math.floor(pick * outcomes.length))]!;
}

/** What raising an item to `upgraded` costs, in gold. */
export function upgradeCost(upgraded: InventoryItem) {
  return Math.round(Number(upgraded.cost ?? 0) * UPGRADE_PRICE_TIMES);
}

/** Which step up the forge each rarity is: magic the first, a unique or set piece the last. */
const FORGE_STEP: Record<string, number> = { magic: 1, rare: 2, pristine: 3, unique: 4, set: 4 };

/**
 * The material forging `item` into `upgraded` takes: its core material, one
 * more than the step, so it climbs with the gold and the risk (2 to magic, up to 5 to a unique).
 * Always more than the one a break gives back, so a broken piece never refunds its material.
 * None for gear made of no material (glasses).
 */
export function forgeMaterial(
  item: InventoryItem,
  upgraded: InventoryItem,
): { key: string; amount: number } | undefined {
  const key = coreMaterial(item);
  return key ? { key, amount: (FORGE_STEP[upgraded.rarity] ?? 1) + 1 } : undefined;
}

/** The break chance at the last step. The ones before climb to it on a curve: 5%, 20%, 45%, 80%. */
const LAST_STEP_BREAK_CHANCE = 0.8;

/**
 * The chance, 0 to 1, that forging `upgraded` breaks it instead, and it is lost. It grows with the
 * square of the step, so the first is a small risk and the last a likely loss.
 */
export function breakChance(upgraded: InventoryItem) {
  const step = FORGE_STEP[upgraded.rarity] ?? 0;
  return LAST_STEP_BREAK_CHANCE * (step / 4) ** 2;
}

/** What the player put in the forge, and where they dropped the forged piece. */
export interface ForgeRequest {
  itemId: string;
  /** The keeper's craft: a smith forges metal and wood, a tailor hide and cloth. */
  craft?: ForgeCraft;
  to?: MoveEndpoint | null;
}

/** The forge's dice, each 0 to 1: whether it breaks, and which unique or set piece it becomes. */
export interface ForgeRolls {
  roll: number;
  pick: number;
}

export type UpgradeResult =
  | {
      upgraded: true;
      state: InventoryState;
      /** The forged piece, or the one lost when it `broke`. */
      item: InventoryItem;
      cost: number;
      broke: boolean;
      /** What a broken piece left behind: one of its core material, or its ore for metal. */
      salvage?: InventoryItem;
    }
  | { upgraded: false; error?: string };

/**
 * Raises the item with this id one rarity: loose, in a bag, or worn. Paid in gold and its core
 * material, one more than the step, from wherever they are carried, either way;
 * when `roll` falls under its break chance, the piece breaks, cards and all, leaving one of its
 * core material, or for metal its ore (made by `build`), in the bags.
 * A forged piece goes where it was dropped (`to`) if that slot is empty, as spellcraft's does,
 * else stays where it was. Never changes `state`.
 */
export function upgradeRarity(
  state: InventoryState,
  { itemId: id, to, craft = "smith" }: ForgeRequest,
  { roll, pick }: ForgeRolls,
  build: (key: string) => InventoryItem | null,
): UpgradeResult {
  const loose = findInventoryItemById(state.inventory, id);
  const inBag = loose ? undefined : findBagItemById(state.inventory, id).item;
  const worn = loose || inBag ? undefined : findEquipmentById(state.equipment, id);
  const item = loose ?? inBag ?? worn?.item;
  if (!item) return { upgraded: false, error: "You don't have that item." };
  const upgraded = upgradedItem(item, pick, craft);
  if (!upgraded) {
    const base = getCatalogItem(item.key);
    const other = craft === "smith" ? "tailor" : "smith";
    const error =
      base && takesSlots(base) && forgeCraftOf(base) !== craft
        ? `${item.name} is a ${other}'s work, not mine.`
        : item.mods?.length
          ? `${item.name} is as fine as I can forge it.`
          : `${item.name} can't be forged.`;
    return { upgraded: false, error };
  }
  const cost = upgradeCost(upgraded);
  if (state.gold < cost) return { upgraded: false, error: `You need ${cost} gold.` };
  /* Its material is spent with the gold, wherever it is carried, piece surviving or not */
  const material = forgeMaterial(item, upgraded);
  const spent = material ? takeByKey(state, material.key, material.amount) : state;
  if (!spent) {
    const name = getCatalogItem(material!.key)?.name ?? material!.key;
    return { upgraded: false, error: `You need ${material!.amount} ${name}.` };
  }

  const broke = roll < breakChance(upgraded);
  const result = { upgraded: true as const, item: broke ? item : upgraded, cost, broke };
  const paid = { ...state, ...spent, gold: state.gold - cost };
  /* The state with this slot holding `value`: the piece forged, or gone */
  const putBack = (value: InventoryItem | null): InventoryState => {
    if (loose) return { ...paid, inventory: updateInventoryItemAtId(paid.inventory, id, value) };
    if (inBag) return { ...paid, inventory: updateBagItemAtId(paid.inventory, id, value) };
    return { ...paid, equipment: withSlot(paid.equipment, worn!.slotName!, value) };
  };
  if (broke) {
    const material = salvageMaterial(item);
    const salvage = material ? build(material) : null;
    const gone = putBack(null);
    if (!salvage) return { ...result, state: gone };
    return {
      ...result,
      salvage,
      state: { ...gone, inventory: addInventoryItem(gone.inventory, salvage) },
    };
  }
  const moved = to ? placeAt(putBack(null), to, upgraded) : null;
  return { ...result, state: moved ?? putBack(upgraded) };
}
