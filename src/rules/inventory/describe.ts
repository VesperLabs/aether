import {
  getSetBonus,
  type SetBonus,
  isRangedType,
  ItemBuilder,
  modGearTypes,
  sumMods,
  type GearType,
  type ModName,
  type ScaledMod,
  findSpell,
  getCatalogItem,
  spellDetails,
  type TriggerDefinition,
} from "@/content";
import { getAbilityCosts, type CostedAbility } from "@/rules/combat";
import { isChargedAbility } from "@/rules/spells";
import { areaLines } from "./spell-area";
import { isSwingStat, requirementText } from "@/rules/stats";
import { CONSUMABLES_BASES } from "./constants";
import { itemHasRequiredStats } from "./requirements";
import {
  buffLines,
  chanceRange,
  percentLines,
  statLines,
  triggerLines,
  type StatLine,
  type StatValue,
  type TriggerLine,
} from "./stat-lines";

export type { StatLine, TriggerLine } from "./stat-lines";

/** An item to describe: one a player owns, or a wiki definition whose stats are `[min, max]` ranges. */
export interface DescribableItem {
  name?: string;
  base?: string;
  slot?: string;
  type?: string;
  rarity?: string;
  rank?: number;
  amount?: number;
  cost?: number;
  stats?: Record<string, StatValue>;
  percentStats?: Record<string, StatValue>;
  effects?: Record<string, StatValue>;
  cast?: Record<string, StatValue>;
  requirements?: Record<string, number | string>;
  buffs?: Record<string, number>;
  buffChance?: number;
  triggers?: readonly TriggerDefinition[];
  setName?: string;
  /** Gear's mod slots, `null` while empty, and a unique's own mod on top. Both scale by tier. */
  mods?: readonly (string | null)[];
  fixedMod?: string;
  /** Cards only: the mod the card puts in a slot, shown at tier 1. */
  mod?: string;
  tier?: number;
  space?: number;
  items?: readonly unknown[];
}

/** The player an item is compared against: requirements met, set pieces worn. */
export type DescribePlayer = Parameters<typeof itemHasRequiredStats>[0]["player"] & {
  state?: { setPieces?: Readonly<Record<string, number>> } | null;
};

export interface ItemDescription {
  title: string;
  /** "Lv. n" for spells. */
  level?: number;
  /** Gear's tier, shown before its rarity and kind. */
  tier?: number;
  amount?: number;
  rarity?: string;
  kind: string;
  /** Bonuses to whoever holds it. */
  stats: StatLine[];
  /** Spells only: what casting it takes (cast time, cooldown). */
  cast: StatLine[];
  /** What it does where it lands: a spell's damage, a potion's heal. Its `buffs` go with these. */
  effects: StatLine[];
  /** A spell's: how often it lands on a hit, 100 when always. */
  buffs: {
    name: string;
    level: number;
    chancePercent?: number;
    chanceRange?: [tap: number, full: number];
    stats: StatLine[];
  }[];
  requirements: (StatLine & { met: boolean })[];
  /** Its set: how many pieces it has and are worn, and each bonus, fewest pieces first. */
  set?: {
    name: string;
    pieces: number;
    worn: number;
    tiers: {
      pieces: number;
      active: boolean;
      stats: StatLine[];
      triggers: TriggerLine[];
    }[];
  };
  /**
   * What the item's mods add, left out of `stats`: a unique's own mod on its own (`fixed`), then
   * every other mod and trigger (`added`), and its slots (`true` where a mod fills one).
   */
  mods: { fixed?: ModLines; added: ModLines; slots: boolean[] };
  /** Cards only: the gear their mod can go on. */
  fits?: readonly GearType[];
  space?: { used: number; total: number };
  /** What double-clicking does, if anything. */
  action?: "consume" | "open";
  /** A spell's description, else its flavor text, by `key` (built items drop it). */
  description?: string;
  cost: number;
  resourceCosts: { resource: "mp" | "hp"; amount: number }[];
}

/** What some mods add, as stat lines and procs. */
export interface ModLines {
  stats: StatLine[];
  triggers: TriggerLine[];
  /**
   * Weapons only: the mod stats that count from both hands (spell power), split from `stats`
   * and `triggers`, which only this weapon's own swings get.
   */
  global?: StatLine[];
}

/** With `perTier` (a card), each line is marked with how it grows with the gear's tier. */
const modStatLines = (mod: ScaledMod, perTier = false) => [
  ...statLines(mod.stats, "", perTier ? "(×tier)" : undefined),
  ...percentLines(mod.percentStats, perTier),
];

/**
 * A weapon's mods split in two: what only its own swings get (damage, speed, crit, its "when
 * you hit" triggers), and what counts from either hand (`global`), as armour's does.
 */
function perHand(lines: ModLines): ModLines {
  /* A damage range is labelled "Damage" or "FireDamage", after its min and max */
  const isSwing = (line: StatLine) => isSwingStat(line.label) || isSwingStat(`min${line.label}`);
  return {
    stats: lines.stats.filter(isSwing),
    triggers: lines.triggers,
    global: lines.stats.filter((line) => !isSwing(line)),
  };
}

/** `triggers` with each of `part` taken out once. */
function withoutTriggers(triggers: readonly TriggerDefinition[] = [], part: TriggerDefinition[]) {
  const left = part.map((trigger) => JSON.stringify(trigger));
  return triggers.filter((trigger) => {
    const index = left.indexOf(JSON.stringify(trigger));
    if (index >= 0) left.splice(index, 1);
    return index < 0;
  });
}

/** An item's kind in words: `heavy-plate-armor` and `shortBow` as "heavy plate armor", "short bow". */
const kindName = (base: string) =>
  base
    .replace(/-/g, " ")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .toLowerCase();

/** `total` without `part`: an item's own stats, once its mods are taken back out. */
function without(total: Record<string, StatValue> = {}, part: Record<string, number>) {
  const rest: Record<string, StatValue> = {};
  for (const [stat, value] of Object.entries(total)) {
    const left = typeof value === "number" ? value - (part[stat] ?? 0) : value;
    if (left !== 0) rest[stat] = left;
  }
  return rest;
}

/**
 * Everything an item tooltip shows, worked out once for the game and the wiki.
 * With a `player`, requirements and the set bonus are checked against them;
 * without one (the wiki item list) every requirement counts as met and the set as active.
 */
export function describeItem(
  item: DescribableItem,
  player?: DescribePlayer | null,
): ItemDescription {
  const isSpell = item.type === "spell" || item.slot === "spell";
  const requirements = item.requirements ?? {};
  const set = item.setName ? getSetBonus(item.setName) : undefined;
  const base = item.base ?? "";
  const tier = item.tier ?? 1;
  const fixed = item.fixedMod ? sumMods([item.fixedMod as ModName], tier) : undefined;
  const slotted = sumMods((item.mods ?? []).filter(Boolean) as ModName[], tier);
  const card = item.mod ? sumMods([item.mod as ModName], 1) : undefined;
  const mods = sumMods([item.fixedMod, ...(item.mods ?? [])].filter(Boolean) as ModName[], tier);

  const isOwnBuff = ([name]: [string, number]) => isSpell && name === base;
  const isGear = !isSpell && item.slot !== "stackable" && item.base !== "card";
  const isWeapon = item.type === "weapon" || isRangedType(item.type);
  const hands = (lines: ModLines) => (isWeapon ? perHand(lines) : lines);
  const ownBuffs = Object.entries(item.buffs ?? {}).filter(isOwnBuff);
  const castBuffs = Object.entries(item.buffs ?? {}).filter((buff) => !isOwnBuff(buff));
  /*
   * How long before a spell can be cast again: its own cooldown, plus the caster's cast delay when
   * we know who's looking (the wiki doesn't, so shows the spell's own)
   */
  const channel = isSpell ? findSpell(base)?.channel : undefined;
  const ownCooldown = (spellDetails as Record<string, { cooldown?: number }>)[base]?.cooldown ?? 0;
  const cooldown = isSpell ? ownCooldown + (player?.stats?.castDelay ?? 0) : 0;

  return {
    title: item.name ?? "",
    level: isSpell ? item.rank : undefined,
    tier: isGear ? tier : undefined,
    amount: (item.amount ?? 0) > 1 ? item.amount : undefined,
    rarity: item.rarity,
    /* A spell says how it reaches its victims: "projectile spell" */
    kind: isSpell
      ? [findSpell(base)?.delivery.type, "spell"].filter(Boolean).join(" ")
      : kindName(base),
    stats: [
      ...statLines(without(item.stats, mods.stats)),
      ...percentLines(without(item.percentStats, mods.percentStats)),
    ],
    cast: [
      ...statLines(item.cast),
      ...(cooldown > 0 ? statLines({ cooldown }) : []),
      ...(isSpell ? areaLines(base, item.rank ?? 1) : []),
    ],
    /* A spell that casts itself (Haste) does what its buff does, as a damage spell's damage */
    effects: [
      ...statLines(item.effects),
      ...ownBuffs.flatMap(([name, level]) => buffLines(name, level)),
      /* A channelled spell (Bandage) does what its channel buff does while it's held */
      ...(channel ? buffLines(channel, item.rank ?? 1) : []),
    ],
    buffs: castBuffs.map(([name, level]) => ({
      name,
      level,
      /* A spell says how often each lands, even when it always does */
      ...(isSpell && { chancePercent: item.buffChance ?? 100 }),
      /* A charged spell procs as hard as it was held, as a weapon's triggers do */
      ...(isSpell &&
        item.buffChance !== undefined &&
        isChargedAbility(item) && { chanceRange: chanceRange(item.buffChance) }),
      stats: buffLines(name, level),
    })),
    requirements: Object.entries(requirements).map(([label, value]) => ({
      label,
      value: requirementText(label, value),
      met: !player || itemHasRequiredStats({ requirements, player, key: label }),
    })),
    set: set && setLines(set, player ? (player.state?.setPieces?.[item.setName!] ?? 0) : null),
    mods: {
      fixed: fixed && hands({ stats: modStatLines(fixed), triggers: triggerLines(fixed.triggers) }),
      added: card
        ? { stats: modStatLines(card, true), triggers: triggerLines(card.triggers, true) }
        : hands({
            stats: modStatLines(slotted),
            /* Gear only gets triggers from its mods, so whatever isn't the fixed mod's is added */
            triggers: triggerLines(withoutTriggers(item.triggers, fixed?.triggers ?? [])),
          }),
      slots: (item.mods ?? []).map(Boolean),
    },
    fits: item.mod ? modGearTypes(item.mod) : undefined,
    space: item.space
      ? { used: item.items?.filter(Boolean).length ?? 0, total: item.space }
      : undefined,
    action: CONSUMABLES_BASES.includes(base) ? "consume" : base === "bag" ? "open" : undefined,
    description: isSpell
      ? (spellDetails as Record<string, { description?: string }>)[base]?.description
      : getCatalogItem((item as { key?: string }).key ?? "")?.flavor,
    cost: ItemBuilder.getItemCost(item) * (item.amount || 1),
    resourceCosts: Object.entries(getAbilityCosts(item as CostedAbility))
      .filter(([, amount]) => amount > 0)
      .map(([resource, amount]) => ({ resource: resource as "mp" | "hp", amount })),
  };
}

/** A set's bonuses, each active once `worn` pieces reach it; all are, with no wearer (`null`). */
function setLines(set: SetBonus, worn: number | null): NonNullable<ItemDescription["set"]> {
  return {
    name: set.name,
    pieces: set.pieces,
    worn: worn ?? set.pieces,
    tiers: set.tiers.map((tier) => ({
      pieces: tier.pieces,
      active: worn === null || worn >= tier.pieces,
      stats: [...percentLines(tier.percentStats), ...statLines(tier.stats)],
      triggers: triggerLines(tier.triggers),
    })),
  };
}
