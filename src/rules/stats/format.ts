import { DOT_TICK_MS, getMeleeRange, HEAL_TICK_MS, isDotStat, WEAPON_TYPE_NAMES } from "@/content";

/** Ms as seconds, at most two decimals and no trailing zeros: 900 is "0.9s", 1000 is "1s". */
export function convertMsToS(s: number, digits = 2) {
  return Number((s / 1000).toFixed(digits)) + "s";
}

/*
 * A cooldown is the spell's own plus the caster's cast delay, which their stats shave by odd
 * amounts (7.97s): it reads to a tenth of a second, as it feels.
 */
const COOLDOWN_DIGITS = 1;

/** A sword's reach: weapon ranges read as multiples of it, "2×" reaching twice as far. */
const SWORD_RANGE = getMeleeRange("weapon-sword");

type StatValue = number | string;

/** Stats whose key doesn't read well spaced out: `regenHp` is "hp regen", as everywhere else. */
const STAT_LABELS: Readonly<Record<string, string>> = {
  regenHp: "hp regen",
  regenMp: "mp regen",
};

/** A stat key in words: "attackDelay" reads "attack Delay" (tooltips capitalize each word). */
export const statLabel = (key: string) =>
  STAT_LABELS[key] ?? key.replace(/([a-z])([A-Z])/g, "$1 $2");
export type FormattedStat = StatValue | StatValue[];

/** Stats that read as one line when an item gives all of them equally. */
const GROUPS: [name: string, keys: string[]][] = [
  ["allAttributes", ["strength", "dexterity", "intelligence", "vitality"]],
  ["allResistances", ["fireResistance", "waterResistance", "lightResistance", "earthResistance"]],
];

/** Each group given equally as one stat (`allResistances`), in its first member's place. */
function mergeGroups(stats: Record<string, StatValue>): Record<string, StatValue> {
  let merged = stats;
  for (const [name, keys] of GROUPS) {
    const first = merged[keys[0]!];
    if (!first || !keys.every((key) => merged[key] === first)) continue;
    merged = Object.fromEntries(
      Object.entries(merged).flatMap(([key, value]) =>
        key === keys[0] ? [[name, value]] : keys.includes(key) ? [] : [[key, value]],
      ),
    );
  }
  return merged;
}

export const formatStats = (stats: Record<string, StatValue> = {}) =>
  Object.entries(mergeGroups(stats)).reduce<Record<string, FormattedStat>>((acc, [key, value]) => {
    /* A spell's costs show as their own pills (`resourceCosts`), not among its cast lines */
    if (["mpCost", "hpCost"].includes(key)) return acc;

    // combine damage min-max into one x - x stat:
    if ((key?.includes("Damage") && key?.includes("max")) || key?.includes("min")) {
      const identifier = key.replace("min", "").replace("max", "");
      if (!acc.hasOwnProperty(identifier)) {
        acc[identifier] = formatStat(identifier, [
          stats?.[`min${identifier}`] || 0,
          stats[`max${identifier}`] || 0,
        ]);
      }
    } else {
      acc[key] = formatStat(key, value);
    }

    return acc;
  }, {});

/**
 * A stat number as it should read: at most two decimals, so a sum like 0.1 + 0.2 shows as 0.3,
 * not 0.30000000000000004. Text passes through.
 */
export const roundStat = (value: number) => Math.round(value * 100) / 100;
const roundTo = (value: number, decimals: number) => Number(value.toFixed(decimals));
const tidy = (value: StatValue): StatValue =>
  typeof value === "number" ? roundStat(value) : value;

const formatStat = (key: string, raw: FormattedStat): FormattedStat => {
  const value = Array.isArray(raw) ? raw.map(tidy) : tidy(raw);
  if (isDotStat(key)) {
    /* Damage over time reads as per second, whatever its tick */
    const perSecond = (item: StatValue) =>
      typeof item === "number" ? `${roundStat((item * 1000) / DOT_TICK_MS[key])}/s` : item;
    return Array.isArray(value) ? value.map(perSecond).join(" ↔ ") : perSecond(value);
  }
  /* Healing over time reads per tick, so a small heal doesn't round to a fraction */
  if (key === "healHp" && typeof value === "number")
    return `+${value} / ${convertMsToS(HEAL_TICK_MS)}`;
  if (key === "healPercent" && typeof value === "number")
    return `+${value}% max hp / ${convertMsToS(HEAL_TICK_MS)}`;
  if ((key === "regenHp" || key === "regenMp") && typeof value === "number") return `+${value}%`;
  /* A buff that lasts until something breaks it (stealth) has a duration of -1 */
  if (key === "duration" && typeof value === "number" && value < 0) return "∞";
  if (key === "range" && typeof value === "number") return `${roundTo(value / SWORD_RANGE, 1)}×`;
  if (key.includes("Damage")) {
    if (Array.isArray(value)) {
      const formattedValue = value.map((item) => `${item}`).join(" ↔ ");
      return formattedValue;
    }
    return value;
  } else if (["hp", "mp"].includes(key)) {
    if (Array.isArray(value)) {
      const formattedValue = value.map((item) => `+${item}`).join(" ↔ ");
      return formattedValue;
    }
    return "+" + value;
  } else if (
    key.includes("Delay") ||
    key.includes("duration") ||
    key === "castTime" ||
    key === "chargeTime" ||
    key === "cooldown"
  ) {
    const digits = key === "cooldown" ? COOLDOWN_DIGITS : undefined;
    if (Array.isArray(value)) {
      const formattedValue = value.map((item) => convertMsToS(Number(item), digits)).join(" ↔ ");
      return formattedValue;
    }
    return convertMsToS(Number(value), digits);
  } else if (
    key.includes("Steal") ||
    key.includes("Chance") ||
    key.includes("Resistance") ||
    key.includes("Conversion") ||
    key.includes("Bonus") ||
    key.includes("magicFind") ||
    key.includes("expGain")
  ) {
    if (Array.isArray(value)) {
      const formattedValue = value.map((item) => `${item}%`).join(" ↔ ");
      return formattedValue;
    }
    return value + "%";
  } else {
    return value;
  }
};

export function msToHours(ms?: number) {
  if (!ms) return 0;
  const millisecondsInHour = 60 * 60 * 1000; // Number of milliseconds in an hour
  return (ms / millisecondsInHour).toFixed(2) + " hrs";
}

/** A requirement's value as it reads: a class as a name ("Mage"), a weapon type by its families. */
export function requirementText(label: string, value: unknown): string {
  const text = String(value);
  if (label === "weaponType") return WEAPON_TYPE_NAMES[text] ?? text;
  return label === "charClass" ? text.charAt(0).toUpperCase() + text.slice(1) : text;
}
