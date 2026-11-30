/* This file and Diablo II are the main reason this game exists */
import { levelPower } from "../power-curve";
import { cloneJson, type Dice } from "../random";
import { MAX_SLOTS } from "./gear-types";
import { getCatalogItem, type CatalogItem } from "./item-catalog";
import { canSlotMod, sumMods, type ModName } from "./mods";
import { rollDrop } from "./item-drops";
import { readRef, type AnyItemRef } from "./item-refs";
import type { ItemRarity } from "./item-types";
import { Item } from "./item";

type Loose = Record<string, any>;

/** Whether a type of item can hold cards at all: gear, not bags, spells or stackables. */
function holdsMods(type: string): boolean {
  return type !== "bag" && type !== "spell" && type !== "stackable";
}

/**
 * Whether an item takes a chosen number of mod slots: made family tiers, whose slots are their
 * rarity. Unique and set gear always has every slot.
 */
export function takesSlots(item: Pick<CatalogItem, "rarity" | "type">): boolean {
  return item.rarity === "common" && holdsMods(item.type);
}

/** Gear's rarity is how many mod slots it has: 1 common, 2 magic, 3 rare, 4 pristine. */
export function rarityForSlots(slots: number): ItemRarity {
  if (slots <= 1) return "common";
  if (slots === 2) return "magic";
  return slots === 3 ? "rare" : "pristine";
}

/** How many slots an item gets when it is built with `wanted`. */
function slotCount(item: CatalogItem, wanted = 0): number {
  /* A unique material, card or ball is still a stackable: no slots */
  if (item.rarity === "unique" || item.rarity === "set")
    return holdsMods(item.type) ? MAX_SLOTS : 0;
  /* Gear always has at least one slot: a common piece has one */
  return takesSlots(item) ? Math.max(1, Math.min(MAX_SLOTS, Math.floor(wanted))) : 0;
}

/**
 * Builds an item from a ref: a copy of its catalog entry with an id, an amount and its blank mod
 * slots. `null` for a key that doesn't exist.
 */
function buildItem(dice: Dice, ref: AnyItemRef, amount = 1): Item | null {
  const { key, slots } = readRef(ref);
  const found = getCatalogItem(key);
  if (!found) {
    console.log(`🔧 No item called ${key}`);
    return null;
  }

  const item: Loose = cloneJson(found);
  delete item.flavor;
  const count = slotCount(found, slots);
  if (takesSlots(found)) item.rarity = rarityForSlots(count);
  if (count) item.mods = new Array(count).fill(null);
  item.tint ??= "0xFFFFFF";
  item.amount = amount;
  item.id = item.slot === "stackable" ? key : dice.newId();
  if (item.space) item.items = new Array(item.space).fill(null);
  item.cost = getItemCost(item);
  return new Item(item);
}

/**
 * The item with these mods in its slots, its stats rebuilt from its catalog entry plus what the
 * mods add at its tier. A mod that doesn't exist or can't go on this gear leaves its slot empty.
 */
function withMods<T extends Loose>(item: T, mods: readonly (string | null | undefined)[]): T {
  const base = getCatalogItem(item.key);
  if (!base || !item.mods) return item;
  const slotted: (ModName | null)[] = item.mods.map((_: unknown, i: number) => {
    const mod = mods[i];
    return mod && canSlotMod(mod, base.type) ? mod : null;
  });
  const added = sumMods(
    slotted.filter((mod): mod is ModName => !!mod),
    base.tier,
  );
  const sum = (a: Loose = {}, b: Loose = {}) => {
    const total: Loose = { ...a };
    for (const [stat, value] of Object.entries(b)) total[stat] = (total[stat] ?? 0) + value;
    return total;
  };
  return {
    ...item,
    mods: slotted,
    stats: sum(base.stats, added.stats),
    percentStats: sum(base.percentStats, added.percentStats),
    triggers: [...(base.triggers ?? []), ...added.triggers],
  };
}

/** What a merchant pays: grows with the item's level and its rarity. */
const RARITY_VALUE: Record<string, number> = {
  common: 5,
  magic: 10,
  rare: 50,
  pristine: 75,
  unique: 100,
  set: 100,
};

/**
 * What a merchant pays for a stackable: potions and food are pocket change, but rarer finds (crystals,
 * wyrm scales) are worth the trip back to town.
 */
const STACKABLE_VALUE: Record<string, number> = { common: 1, magic: 3, rare: 8, unique: 20 };

/**
 * A card is worth more than the gear its mob drops: it's a mod for life. Bosses' cards most, and
 * every card more the stronger its mob.
 */
const CARD_VALUE: Record<string, number> = { common: 15, magic: 40, rare: 100, unique: 250 };

function getItemCost(item: Loose): number {
  if (item?.cost) return item.cost;
  const power = levelPower(item?.level ?? 1);
  if (item.slot === "spell") return Math.round(50 * power);
  if (item.base === "card") {
    return Math.round((CARD_VALUE[item.rarity] ?? 1) * levelPower(item.mobLevel ?? 1));
  }
  if (item.slot === "stackable") return Math.round((STACKABLE_VALUE[item.rarity] ?? 1) * power);
  return Math.round((RARITY_VALUE[item?.rarity] ?? 1) * power);
}

export const ItemBuilder = { rollDrop, buildItem, getItemCost, withMods };
