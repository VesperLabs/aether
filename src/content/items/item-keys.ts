import { ITEM_CATALOG } from "./item-catalog";

/** Where an item key lives in `itemList`. Every key is unique across types. */
export interface ItemKeyEntry {
  key: string;
  type: string;
  rarity: string;
  /** The display name, e.g. "Fox Blade" for `foxBlade`. Spells add their level: "Fireball Lv. 2". */
  name: string;
  /** Its gear family, e.g. "fist" for a katar. Spells and stackables have none. */
  base?: string;
  /** How strong it is, for tiered gear. */
  tier?: number;
  /** What the item looks like, enough to draw an icon. */
  look: ItemLook;
}

export interface ItemLook {
  slot?: string;
  texture?: string;
  tint?: string;
}

export const ITEM_KEYS: readonly ItemKeyEntry[] = Object.values(ITEM_CATALOG).map(
  ({ key, type, rarity, name, rank, tier, slot, texture, tint, base }) => ({
    key,
    base: slot === "spell" || !base ? undefined : base,
    tier,
    type,
    rarity,
    name: slot === "spell" && rank ? `${name} Lv. ${rank}` : name,
    look: { slot, texture, tint },
  }),
);

const BY_LOWER_KEY = new Map(ITEM_KEYS.map((entry) => [entry.key.toLowerCase(), entry]));
/* Names squashed the same way, so "copper ingot" and "copperingot" both find `copperIngot` */
const squash = (text: string) => text.toLowerCase().replace(/\s+/g, "");
const BY_NAME = new Map(ITEM_KEYS.map((entry) => [squash(entry.name), entry]));

/** Looks up an item by key or by name, ignoring case and spaces. */
export function findItemKey(key: string): ItemKeyEntry | undefined {
  return BY_LOWER_KEY.get(key.toLowerCase()) ?? BY_NAME.get(squash(key));
}

/**
 * Command words with an item's name first, the name as one word: names have spaces ("copper
 * ingot"). The name takes words until it is an item, or the next word is a number (a count).
 */
export function joinItemWords(words: readonly string[]): string[] {
  if (words.length < 2) return [...words];
  let name = words[0]!;
  let i = 1;
  while (i < words.length && !findItemKey(name) && !/^\d+$/.test(words[i]!)) {
    name = `${name} ${words[i]}`;
    i++;
  }
  return [name, ...words.slice(i)];
}
