import { recolorTexture, type Recolor } from "../assets/recolor";
import { getMeleeRange } from "../assets/weapon-tips";
import { tierLevel } from "../power-curve";
import { gearFamilies, gearUniques } from "./gear-data";
import {
  MAX_SLOTS,
  type FamilyDefinition,
  type GearType,
  type UniqueDefinition,
} from "./gear-types";
import { itemSetList } from "./item-sets";
import type { ItemDefinition, ItemRarity } from "./item-types";
import type { ResourceLine } from "./gear-types";
import { readRef, type AnyItemRef } from "./item-refs";
import { sumMods, type ModName } from "./mods";
import { cardItems } from "./card";
import { spellItems } from "./spell";
import { stackableItems } from "./stackable";
import { resourceItems } from "./resources";

type Loose = Record<string, any>;

/**
 * An item as the game knows it before it is built: its stats with nothing slotted, at its tier.
 * A built item is a copy of this with an id, an amount and its blank mod slots.
 */
export interface CatalogItem {
  key: string;
  type: string;
  /** The family's for gear, the table's for everything else. Common gear rolls its own on drop. */
  rarity: ItemRarity;
  tier: number;
  level: number;
  /** Spells only: their rank, the same as their tier. */
  rank?: number;
  /** Crafting resources only: the line they belong to (ore, wood, gem, bar, ...). */
  line?: ResourceLine;
  /** Crafting resources only: how often it drops next to others of its rarity, 1 by default. */
  dropWeight?: number;
  /** The family for gear; the item's kind (`food`, `fireball`) for the rest. */
  base: string;
  name: string;
  flavor?: string;
  slot: string;
  texture: string;
  tint?: string;
  /** A recoloured item's: the texture its art is baked from, and its colours (see `Recolor`). */
  recolorFrom?: string;
  recolor?: Recolor;
  stats: Loose;
  /** Spells only: what casting it takes (see `CastBlock`). */
  cast?: Loose;
  percentStats?: Loose;
  effects?: Loose;
  requirements: Loose;
  buffs?: Loose;
  buffChance?: number;
  triggers?: Loose[];
  /** Cards only: the mod the card puts in a slot. */
  mod?: ModName;
  /** A unique's or set piece's own mod, already in its stats. */
  fixedMod?: ModName;
  /** A unique's or set piece's slots, always empty here. Common gear gets its own when built. */
  mods?: null[];
  setName?: string;
  space?: number;
  cost?: number;
  exclusive?: boolean;
  /** Made at a crafter, never a random drop: a crafted family's plain tiers, not its uniques. */
  crafted?: boolean;
}

/** These stats are the same at every tier: speeds, reach, cast times and chances. Costs grow. */
const STATIC_STATS = new Set([
  "walkSpeed",
  "attackDelay",
  "chargeTime",
  "castDelay",
  "castTime",
  "range",
  "blockChance",
]);

const SLOT_OF: Partial<Record<GearType, string>> = {
  weapon: "hands",
  bow: "hands",
  crossbow: "hands",
  shield: "hands",
};

/** The stat requirement that asks for the most: the heaviest gear's. */
const FULL_REQUIREMENT = 8;
/**
 * The heaviest gear asks for this much more than its level (plus one), a little past what every
 * class has there (the level plus one): the class it suits wears it at once, the others a few
 * levels later. Lighter gear asks for its share of that, which anyone clears.
 */
const HEAVY_REQUIREMENT_SCALE = 1.2;

/**
 * Stat requirements grow with the tier's level: a family's number out of `FULL_REQUIREMENT`, so
 * the heaviest gear asks for the most (see `HEAVY_REQUIREMENT_SCALE`) and lighter gear less.
 */
function scaleRequirements(block: Loose | undefined, tier: number): Loose {
  const scaled: Loose = {};
  for (const [stat, value] of Object.entries(block ?? {})) {
    const grows = typeof value === "number" && !STATIC_STATS.has(stat);
    scaled[stat] = grows
      ? Math.max(
          1,
          Math.round(
            (Math.min(value, FULL_REQUIREMENT) / FULL_REQUIREMENT) *
              (tierLevel(tier) * HEAVY_REQUIREMENT_SCALE + 1),
          ),
        )
      : value;
  }
  return scaled;
}

/**
 * A family's stats times the tier, to the nearest whole number. A stat can be a fraction, the way
 * buffs grow by decimals per level, so it still grows evenly: `minDamage: 0.5` is 1 at tier 1,
 * 2 at tier 3 and 3 at tier 6, never stuck at 0.
 */
function scale(block: Loose | undefined, tier: number): Loose {
  const scaled: Loose = {};
  for (const [stat, value] of Object.entries(block ?? {})) {
    const grows = typeof value === "number" && !STATIC_STATS.has(stat);
    scaled[stat] = grows ? Math.round(value * tier) : value;
  }
  return scaled;
}

function add(into: Loose, from: Loose) {
  for (const [stat, value] of Object.entries(from)) into[stat] = (into[stat] ?? 0) + value;
  return into;
}

/** A family's base at `tier`, with `look` on top and an optional fixed mod added in. */
function gearItem(
  key: string,
  familyKey: string,
  tier: number,
  look: Pick<
    UniqueDefinition,
    "name" | "flavor" | "texture" | "tint" | "mod" | "exclusive" | "recolor"
  >,
  rarity: ItemRarity,
): CatalogItem {
  const family: FamilyDefinition = gearFamilies[familyKey as keyof typeof gearFamilies];
  const level = tierLevel(tier);
  const art = look.texture ?? family.texture;
  /* A recoloured piece draws its own baked texture, cut from the same art */
  const texture = look.recolor ? recolorTexture(art, key) : art;
  const mod = look.mod ? sumMods([look.mod], tier) : undefined;
  const stats = add(scale(family.stats, tier), mod?.stats ?? {});
  /* A melee weapon reaches as far as its art: never hand-written, so it can't drift from the swing */
  if (family.type === "weapon") stats.range = getMeleeRange(texture);
  const isBag = family.type === "bag";

  return {
    key,
    type: family.type,
    rarity,
    tier,
    level,
    base: familyKey,
    name: look.name,
    flavor: look.flavor,
    slot: SLOT_OF[family.type] ?? family.type,
    texture,
    tint: look.tint,
    ...(look.recolor && { recolorFrom: art, recolor: look.recolor }),
    stats,
    percentStats: mod?.percentStats,
    effects: scale(family.effects, tier),
    requirements: {
      ...(level > 1 && !isBag && { level }),
      ...scaleRequirements(family.requirements, tier),
    },
    triggers: mod?.triggers,
    fixedMod: look.mod,
    /* Uniques and sets have every slot; plain gear its one slot, as built; bags none */
    mods: look.mod ? new Array(MAX_SLOTS).fill(null) : isBag ? undefined : [null],
    space: family.space && family.space * tier,
    exclusive: look.exclusive,
    ...(family.crafted && !look.mod && { crafted: true }),
  };
}

function* gear(): Generator<CatalogItem> {
  for (const [familyKey, family] of Object.entries(gearFamilies)) {
    const rarity = family.type === "bag" ? "rare" : "common";
    for (const [index, tier] of family.tiers.entries()) {
      if (tier) yield gearItem(tier.key, familyKey, index + 1, tier, rarity);
    }
  }
  for (const [key, unique] of Object.entries(gearUniques) as [string, UniqueDefinition][]) {
    yield gearItem(key, unique.family, unique.tier, unique, "unique");
  }
  for (const [setName, set] of Object.entries(itemSetList)) {
    for (const [key, piece] of Object.entries(set.pieces)) {
      yield { ...gearItem(key, piece.family, set.tier, piece, "set"), setName };
    }
  }
}

/** An item's texture: its own baked one when it is recoloured, remembering the art it came from. */
function recolored(key: string, art: string, recolor: Recolor | undefined) {
  return recolor
    ? { texture: recolorTexture(art, key), recolorFrom: art, recolor }
    : { texture: art };
}

/**
 * Stackables and spells, from tables by rarity. A tier above 1 copies the tier 1 item of the same
 * base, with its stats times the tier, so `fireball2` only writes what makes it Fireball 2.
 */
function* tabled(type: string, table: Partial<Record<ItemRarity, Loose>>): Generator<CatalogItem> {
  const firsts = Object.values(table.common ?? {}).filter((item) => (item.tier ?? 1) === 1);
  for (const [rarity, items] of Object.entries(table) as [ItemRarity, Loose][]) {
    for (const [key, own] of Object.entries(items) as [string, ItemDefinition][]) {
      const tier = own.tier ?? 1;
      const first: Loose = firsts.find((item) => item.base === own.base) ?? {};
      const level = tierLevel(tier);
      const needsLevel = level > 1 && !own.line && own.base !== "material";
      yield {
        ...own,
        key,
        type,
        rarity,
        tier,
        level,
        ...(type === "spell" && { rank: tier }),
        name: own.name ?? first.name,
        flavor: own.flavor ?? first.flavor,
        slot: own.slot ?? first.slot,
        ...recolored(key, own.texture ?? first.texture, own.recolor),
        stats: { ...scale(first.stats, tier), ...own.stats },
        effects: { ...scale(first.effects, tier), ...own.effects },
        cast: { ...scale(first.cast, tier), ...own.cast },
        buffs: own.buffs ?? scale(first.buffs, tier),
        buffChance: own.buffChance ?? first.buffChance,
        requirements: {
          ...(needsLevel && { level }),
          ...scaleRequirements(first.requirements, tier),
          ...own.requirements,
        },
      } as CatalogItem;
    }
  }
}

/** Every item in the game, by key. Keys are unique across every type. */
export const ITEM_CATALOG: Readonly<Record<string, CatalogItem>> = Object.fromEntries(
  [
    ...gear(),
    ...tabled("stackable", stackableItems),
    ...tabled("stackable", resourceItems),
    ...tabled("stackable", cardItems),
    ...tabled("spell", spellItems),
  ].map((item) => [item.key, item]),
);

/** The catalog item a key or ref names. */
export const getCatalogItem = (ref: AnyItemRef): CatalogItem | undefined =>
  ITEM_CATALOG[readRef(ref).key];
