import type { TriggerDefinition } from "../buffs/trigger-types";
import type { PercentStatName, StatName } from "../stats";
import { isRangedType, type GearType } from "./gear-types";

/**
 * How rare and strong a mod is. `normal` mods are plain stats; `major` ones change how an item
 * plays (a trigger, a spell that fires twice) and come from rarer cards.
 */
type ModPower = "normal" | "major";

/**
 * Everything gear does beyond its family's base stats is a mod: a card slotted into one of its
 * slots, a unique's fixed mod, or a set bonus. Each changes one thing: a stat (a damage range
 * counts as one), a percent stat, or a trigger. Values are for tier 1; on an item, stats and
 * trigger levels are multiplied by its tier, the same way buffs scale with their level. Percent
 * stats grow by half a step per tier (`percentScale`): they already grow with the stats they
 * multiply, so a full step would run away. Nothing is rolled.
 */
interface ModDefinition {
  readonly label: string;
  readonly power: ModPower;
  readonly stats?: { readonly [K in StatName]?: number };
  readonly percentStats?: { readonly [K in PercentStatName]?: number };
  /** A trigger's `level` is multiplied by the tier; its chance stays. */
  readonly triggers?: readonly TriggerDefinition[];
  /** The gear it can go on: only a few kinds, so every slot is a choice. */
  readonly types: readonly GearType[];
  /** How it shows on the item: an outline and particles, drawn wherever the item is. */
  readonly effect?: ItemEffect;
}

/** Every look a mod can give an item. Each needs its art in the UI's `ELEMENT_EFFECTS`. */
export type ItemEffect = "fire" | "water" | "light" | "earth" | "holy";

const WEAPONS = ["weapon", "bow", "crossbow"] as const;

/** Rings and amulets. Their own mods change how you grow (loot, exp, pools), not how you fight. */
const JEWELLERY = ["ring", "amulet"] as const;

/**
 * Every trigger mod fires on 20% of fully charged hits, less on quicker ones (see
 * `getProcScale`), so five copies (an intrinsic and four slotted) reach 100%. A "when you hit" mod
 * goes on weapons; a "when you're hurt" one on anything but.
 */
const PERCENT = 20;

const onHit = (type: "buff" | "debuff", name: TriggerDefinition["name"], level = 1) =>
  [{ event: "onAttackHit", type, name, level, percent: PERCENT }] as TriggerDefinition[];

const onHurt = (name: TriggerDefinition["name"], level = 1) =>
  [{ event: "onHurt", type: "buff", name, level, percent: PERCENT }] as TriggerDefinition[];

/* Each mod fits only a few kinds of gear, so every slot is a choice */
const MODS = {
  /* Power */
  sharp: {
    label: "Sharp",
    power: "normal",
    stats: { minDamage: 0.5, maxDamage: 1 },
    types: WEAPONS,
  },
  piercing: {
    label: "Piercing",
    power: "normal",
    stats: { armorPierce: 3 },
    types: ["weapon", "gloves"],
  },
  sturdy: {
    label: "Sturdy",
    power: "normal",
    stats: { defense: 2 },
    types: ["armor", "pants", "shield", "helmet", "gloves", "boots"],
  },
  arcane: {
    label: "Arcane",
    power: "normal",
    stats: { spellPower: 2 },
    types: ["weapon", "helmet", "amulet"],
  },
  lucky: { label: "Lucky", power: "normal", stats: { magicFind: 8 }, types: ["ring"] },
  scholarly: { label: "Scholarly", power: "normal", stats: { expGain: 3 }, types: ["amulet"] },
  fiery: {
    label: "Fiery",
    power: "normal",
    stats: { minFireDamage: 0.5, maxFireDamage: 1 },
    types: WEAPONS,
    effect: "fire",
  },
  frozen: {
    label: "Frozen",
    power: "normal",
    stats: { minWaterDamage: 0.5, maxWaterDamage: 1 },
    types: WEAPONS,
    effect: "water",
  },
  shocking: {
    label: "Shocking",
    power: "normal",
    stats: { minLightDamage: 0.5, maxLightDamage: 1 },
    types: WEAPONS,
    effect: "light",
  },
  earthen: {
    label: "Earthen",
    power: "normal",
    stats: { minEarthDamage: 0.5, maxEarthDamage: 1 },
    types: WEAPONS,
    effect: "earth",
  },
  radiant: {
    label: "Radiant",
    power: "normal",
    stats: { minHolyDamage: 0.5, maxHolyDamage: 1 },
    types: WEAPONS,
    effect: "holy",
  },

  /* Attributes */
  strong: { label: "Strong", power: "normal", stats: { strength: 2 }, types: ["gloves", "ring"] },
  agile: { label: "Agile", power: "normal", stats: { dexterity: 2 }, types: ["boots", "ring"] },
  vital: { label: "Vital", power: "normal", stats: { vitality: 2 }, types: ["armor", "amulet"] },
  wise: { label: "Wise", power: "normal", stats: { intelligence: 2 }, types: ["helmet", "ring"] },

  /* Utility */
  mending: { label: "Mending", power: "normal", stats: { regenHp: 3 }, types: ["armor", "pants"] },
  focused: {
    label: "Focused",
    power: "normal",
    stats: { regenMp: 2 },
    types: ["helmet", "amulet"],
  },
  swift: { label: "Swift", power: "normal", stats: { walkSpeed: 5 }, types: ["boots"] },
  /* Gale Striders only, never a card: walking speed to the cap (600) from the base 100 */
  galeborne: { label: "Galeborne", power: "major", stats: { walkSpeed: 500 }, types: ["boots"] },
  hasty: {
    label: "Hasty",
    power: "normal",
    percentStats: { attackDelay: -12 },
    types: ["weapon", "gloves"],
  },
  /* More of every fire damage you deal, from weapons and spells */
  blazing: {
    label: "Blazing",
    power: "normal",
    percentStats: { fireDamage: 15 },
    types: ["weapon", "gloves"],
    effect: "fire",
  },
  /* More of every water damage you deal, from weapons and spells */
  tidal: {
    label: "Tidal",
    power: "normal",
    percentStats: { waterDamage: 15 },
    types: ["weapon", "gloves"],
    effect: "water",
  },
  casting: {
    label: "Casting",
    power: "normal",
    percentStats: { castDelay: -15 },
    types: ["weapon", "gloves"],
  },
  blocking: { label: "Blocking", power: "normal", stats: { blockChance: 3 }, types: ["shield"] },
  reaching: {
    label: "Reaching",
    power: "normal",
    stats: { range: 0.5 },
    types: ["bow", "crossbow"],
  },
  precise: {
    label: "Precise",
    power: "normal",
    stats: { critChance: 3 },
    types: ["bow", "crossbow", "gloves", "ring"],
  },
  evasive: {
    label: "Evasive",
    power: "normal",
    stats: { dodgeChance: 2 },
    types: ["boots", "accessory"],
  },
  leeching: {
    label: "Leeching",
    power: "normal",
    stats: { hpSteal: 1 },
    types: ["weapon", "ring"],
  },
  siphoning: {
    label: "Siphoning",
    power: "normal",
    stats: { mpSteal: 1 },
    types: ["weapon", "amulet"],
  },

  /* Wards: each guards one place, and the shield takes any */
  flameWard: {
    label: "Flame Ward",
    power: "normal",
    stats: { fireResistance: 5 },
    types: ["armor", "shield"],
  },
  stormWard: {
    label: "Storm Ward",
    power: "normal",
    stats: { lightResistance: 5 },
    types: ["helmet", "shield"],
  },
  tideWard: {
    label: "Tide Ward",
    power: "normal",
    stats: { waterResistance: 5 },
    types: ["boots", "shield"],
  },
  stoneWard: {
    label: "Stone Ward",
    power: "normal",
    stats: { earthResistance: 5 },
    types: ["pants", "shield"],
  },

  /* Percent (and Hasty, Casting): they grow with you already, so they gain only half a step per tier */
  sanguine: { label: "Sanguine", power: "normal", percentStats: { maxHp: 12 }, types: ["amulet"] },
  lunar: { label: "Lunar", power: "normal", percentStats: { maxMp: 12 }, types: ["ring"] },
  mystic: {
    label: "Mystic",
    power: "normal",
    percentStats: { spellPower: 10 },
    types: JEWELLERY,
  },

  /* Major, when you hit: weapons only */
  venomous: {
    label: "Venomous",
    power: "major",
    triggers: onHit("debuff", "poison"),
    types: WEAPONS,
  },
  bleeding: {
    label: "Bleeding",
    power: "major",
    triggers: onHit("debuff", "bleed"),
    types: ["weapon"],
  },
  stunning: {
    label: "Stunning",
    power: "major",
    triggers: onHit("debuff", "stun"),
    types: ["weapon"],
  },
  skewering: {
    label: "Skewering",
    power: "major",
    /* A shot's arrow goes on through everyone it meets, instead of sticking in the first */
    triggers: [
      { event: "onShoot", type: "pierce", name: "pierce", level: 1, percent: PERCENT },
    ] as TriggerDefinition[],
    types: ["bow", "crossbow"],
  },
  slowing: {
    label: "Slowing",
    power: "major",
    triggers: onHit("debuff", "slow"),
    types: ["bow", "crossbow"],
  },
  adrenal: {
    label: "Adrenal",
    power: "major",
    triggers: onHit("buff", "adrenaline"),
    types: WEAPONS,
  },
  vampiric: {
    label: "Vampiric",
    power: "major",
    triggers: onHit("buff", "vampire"),
    types: WEAPONS,
  },
  draining: {
    label: "Draining",
    power: "major",
    triggers: onHit("buff", "siphon"),
    types: WEAPONS,
  },
  frenzied: { label: "Frenzied", power: "major", triggers: onHit("buff", "haste"), types: WEAPONS },

  /* Major, when you're hurt: never on weapons */
  wrathful: {
    label: "Wrathful",
    power: "major",
    triggers: onHurt("brute"),
    types: ["helmet", "gloves"],
  },
  elusive: {
    label: "Elusive",
    power: "major",
    triggers: onHurt("evasion"),
    types: ["boots", "pants"],
  },
  enduring: { label: "Enduring", power: "major", triggers: onHurt("endurance"), types: ["armor"] },
  inspired: { label: "Inspired", power: "major", triggers: onHurt("genius"), types: ["helmet"] },
  lucid: { label: "Lucid", power: "major", triggers: onHurt("clarity"), types: ["amulet"] },
  fortunate: {
    label: "Fortunate",
    power: "major",
    triggers: onHurt("fortune"),
    types: ["accessory"],
  },
  regenerating: {
    label: "Regenerating",
    power: "major",
    triggers: onHurt("regeneration"),
    types: ["armor", "pants"],
  },
  dawning: { label: "Dawning", power: "major", triggers: onHurt("aureole"), types: ["shield"] },

  /* Unique: only on unique cards */
  wyrmscale: {
    label: "Wyrmscale",
    power: "major",
    triggers: onHurt("guard"),
    types: ["armor", "shield"],
  },
} as const satisfies Readonly<Record<string, ModDefinition>>;

export type ModName = keyof typeof MODS;

/** What a mod adds to an item of `tier`: its tier 1 values, times the tier (percents by half steps). */
export interface ScaledMod {
  stats: Record<string, number>;
  percentStats: Record<string, number>;
  triggers: TriggerDefinition[];
}

/**
 * A mod's stats at a tier, exact. Damage can grow in half steps per tier (0.5–1): the stats it
 * adds up into round damage once, so a few small mods still add up.
 */
const times = (block: Readonly<Record<string, number>> = {}, tier: number) =>
  Object.fromEntries(Object.entries(block).map(([stat, value]) => [stat, value * tier]));

/** How much a percent mod grows at `tier`: its tier 1 value, plus half of it per tier above 1. */
const percentScale = (tier: number) => 1 + (tier - 1) / 2;

export function scaleMod(name: ModName, tier: number): ScaledMod {
  const mod: ModDefinition = MODS[name];
  return {
    stats: times(mod.stats, tier),
    percentStats: times(mod.percentStats, percentScale(tier)),
    triggers: (mod.triggers ?? []).map((trigger) => ({ ...trigger, level: trigger.level * tier })),
  };
}

/** Several mods at one tier, added together: a set bonus, or every mod on an item. */
export function sumMods(names: readonly ModName[], tier: number): ScaledMod {
  const total: ScaledMod = { stats: {}, percentStats: {}, triggers: [] };
  for (const scaled of names.map((name) => scaleMod(name, tier))) {
    addInto(total.stats, scaled.stats);
    addInto(total.percentStats, scaled.percentStats);
    total.triggers.push(...scaled.triggers);
  }
  return total;
}

function addInto(into: Record<string, number>, from: Record<string, number>) {
  for (const [stat, value] of Object.entries(from)) into[stat] = (into[stat] ?? 0) + value;
}

/** How an item looks from its mods: the effect of its own mod, then of each filled slot. */
export function itemEffects(
  item: { fixedMod?: string; mods?: readonly (string | null)[] } | null | undefined,
): ItemEffect[] {
  const names = [item?.fixedMod, ...(item?.mods ?? [])];
  const effects = names.map(
    (name) => name && (MODS as Record<string, ModDefinition>)[name]?.effect,
  );
  return [...new Set(effects.filter((effect): effect is ItemEffect => !!effect))];
}

/** The elements a weapon, melee or ranged, shows: none for any other item. */
export function weaponEffects(
  item: { type?: string; fixedMod?: string; mods?: readonly (string | null)[] } | null | undefined,
): ItemEffect[] {
  return item?.type === "weapon" || isRangedType(item?.type) ? itemEffects(item) : [];
}

/** The gear `name` can go on. */
export function modGearTypes(name: string): readonly GearType[] {
  return (MODS as Record<string, ModDefinition>)[name]?.types ?? [];
}

/** Whether `name` is a mod that can go on gear of `type`: what a slotted card must pass. */
export function canSlotMod(name: string, type: string): name is ModName {
  const mod: ModDefinition | undefined = (MODS as Record<string, ModDefinition>)[name];
  return !!mod && (mod.types as readonly string[]).includes(type);
}
