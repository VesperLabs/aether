import { randomNumber, type Dice } from "../random";
import { RARITY_DROP_CHANCE } from "./drop-rates";
import { MAX_SLOTS } from "./gear-types";
import { ITEM_CATALOG } from "./item-catalog";

/** A rolled world drop: the item, and how many blank mod slots it comes with. */
export interface WorldDrop {
  key: string;
  slots: number;
}

/** What a world drop rolls: gear by its number of mod slots (its rarity), then uniques and sets. */
const DROP_ROLLS = [
  { roll: 1, rarity: "common" },
  { roll: 2, rarity: "magic" },
  { roll: 3, rarity: "rare" },
  { roll: 4, rarity: "pristine" },
  { roll: "unique", rarity: "unique" },
  { roll: "set", rarity: "set" },
] as const;

/** How likely each kind of drop is once something drops: its rarity's per-kill odds. */
const DROP_WEIGHTS = DROP_ROLLS.map(({ roll, rarity }) => ({
  roll,
  weight: 1 / RARITY_DROP_CHANCE[rarity],
}));

/** "1 in N" chance that a kill drops a random item at all: every rarity's odds together. */
const WORLD_DROP_CHANCE = Math.round(1 / DROP_WEIGHTS.reduce((sum, { weight }) => sum + weight, 0));

type DropRoll = (typeof DROP_ROLLS)[number]["roll"];

/** What magic find makes more likely: the rare finds, not the filler. */
const BOOSTED = new Set<DropRoll>([3, 4, "unique", "set"]);

/** Magic find with diminishing returns: 250 doubles the odds of rare and better; it never triples them. */
export const MAGIC_FIND_HALF_POINT = 250;

/**
 * A monster drops items from 1 level above its own down to this many levels below, so low
 * items stop cluttering high areas.
 */
const DROP_LEVEL_SPREAD = 16;

const DROPPABLE_TYPES = [
  "bow",
  "crossbow",
  "weapon",
  "helmet",
  "armor",
  "boots",
  "pants",
  "gloves",
  "shield",
  "accessory",
  "ring",
  "amulet",
  "spell",
  "bag",
];

/** Bonus from magic find, as a fraction: diminishing, so stacking it never guarantees uniques. */
export function magicFindBonus(magicFind: number): number {
  const mf = Math.max(0, magicFind);
  return (mf / (mf + MAGIC_FIND_HALF_POINT)) * 2;
}

/**
 * The monster levels that give `key` as a random drop, or undefined when it never drops at
 * random: not a droppable type, kept to the monsters that list it (`exclusive`), or made
 * at a crafter (`crafted`).
 */
export function randomDropLevels(key: string): { min: number; max: number } | undefined {
  const item = ITEM_CATALOG[key];
  if (!item || item.exclusive || item.crafted || !DROPPABLE_TYPES.includes(item.type))
    return undefined;
  return { min: Math.max(1, item.level - 1), max: item.level + DROP_LEVEL_SPREAD };
}

function dropsAt(key: string, mobLevel: number): boolean {
  const levels = randomDropLevels(key);
  return !!levels && mobLevel >= levels.min && mobLevel <= levels.max;
}

function rollKind(dice: Dice, magicFind: number): DropRoll {
  const boost = 1 + magicFindBonus(magicFind);
  const weights = DROP_WEIGHTS.map(({ roll, weight }) => ({
    roll,
    weight: BOOSTED.has(roll) ? weight * boost : weight,
  }));
  const total = weights.reduce((sum, w) => sum + w.weight, 0);
  let left = dice.random() * total;
  for (const { roll, weight } of weights) {
    left -= weight;
    if (left < 0) return roll;
  }
  return 1;
}

/**
 * How many mod slots a plain piece of gear comes with, at the same odds as a world drop's slot
 * count (without uniques and sets, or magic find). Merchants roll their gear with this.
 */
export function rollSlots(dice: Dice): number {
  const weights = DROP_WEIGHTS.filter((w) => typeof w.roll === "number");
  const total = weights.reduce((sum, w) => sum + w.weight, 0);
  let left = dice.random() * total;
  for (const { roll, weight } of weights) {
    left -= weight;
    if (left < 0) return roll as number;
  }
  return 1;
}

/** Keys of `type` items a monster of this level drops: uniques, sets, or everything else. */
function poolFor(type: string, kind: "unique" | "set" | "plain", mobLevel: number): string[] {
  return Object.values(ITEM_CATALOG)
    .filter((item) => item.type === type && dropsAt(item.key, mobLevel))
    .filter((item) =>
      kind === "plain" ? item.rarity !== "unique" && item.rarity !== "set" : item.rarity === kind,
    )
    .map((item) => item.key);
}

/** How many times likelier a spell the killer's class can cast drops than another class's. */
const OWN_CLASS_SPELL_WEIGHT = 3;

/** A spell the killer can cast weighs more; anything else, or no known class, weighs the same. */
function spellWeight(key: string, charClass: string | undefined): number {
  const item = ITEM_CATALOG[key];
  if (!charClass || item?.type !== "spell") return 1;
  const needs = item.requirements?.charClass;
  return !needs || needs === charClass ? OWN_CLASS_SPELL_WEIGHT : 1;
}

/** One of `keys`, the killer's own spells more likely than other classes'. */
function pickFor(dice: Dice, keys: string[], charClass: string | undefined): string {
  const weights = keys.map((key) => spellWeight(key, charClass));
  let left = dice.random() * weights.reduce((sum, w) => sum + w, 0);
  for (let i = 0; i < keys.length; i++) {
    left -= weights[i]!;
    if (left < 0) return keys[i]!;
  }
  return keys[keys.length - 1]!;
}

/**
 * Rolls the random drop of a monster of `mobLevel`: whether anything drops, then what kind, then
 * an item of a random type in the monster's level range. A unique or set roll with nothing to
 * give becomes gear with 3 slots. Items that take no slots ignore the count. Given the killer's
 * class, spells it can cast drop more often than other classes' spells.
 */
export function rollDrop(
  dice: Dice,
  mobLevel: number,
  magicFind = 0,
  charClass?: string,
): WorldDrop | null {
  if (randomNumber(dice, 1, WORLD_DROP_CHANCE) !== 1) return null;
  const kind = rollKind(dice, magicFind);
  const type = DROPPABLE_TYPES[randomNumber(dice, 0, DROPPABLE_TYPES.length - 1)];

  if (kind === "unique" || kind === "set") {
    const special = poolFor(type, kind, mobLevel);
    if (special.length) return { key: pickFor(dice, special, charClass), slots: MAX_SLOTS };
  }

  const plain = poolFor(type, "plain", mobLevel);
  if (!plain.length) return null;
  return { key: pickFor(dice, plain, charClass), slots: typeof kind === "number" ? kind : 3 };
}
