import {
  buffAtLevel,
  buffList,
  growsWithLevel,
  mergeTriggers,
  type BuffDefinition,
  type BuffName,
  type TriggerDefinition,
} from "@/content";
import { getPierceKeep, getProcChance, getProcScale } from "@/rules/combat";
import { formatStats, type FormattedStat } from "@/rules/stats";

/** A stat's value: a number, words, or a wiki definition's `[min, max]` range. */
export type StatValue = number | string | readonly (number | string)[];

/** One stat as a tooltip shows it. */
export interface StatLine {
  label: string;
  value: string;
  /** A small aside after the value: how a card's mod grows with tier, "(×tier)" or "(+0.5s/tier)". */
  note?: string;
}

/** A proc as a tooltip shows it. */
export interface TriggerLine {
  name: string;
  level: number;
  chancePercent: number;
  /** Its chance on a tap and on a full charge (of your hit or shot that sets it off; a hurt proc has none). */
  chanceRange?: [tap: number, full: number];
  when: "hit" | "hurt" | "shot";
  /** A card's mod: the buff's level is the tier of the gear it goes in. */
  perTier?: boolean;
  /** What the buff or debuff does at that level: its duration and stats. */
  stats: StatLine[];
}

const text = (value: FormattedStat | StatValue): string =>
  Array.isArray(value) ? value.join(" ↔ ") : String(value);

/** Formatted stat lines; `[min, max]` ranges read "min ↔ max". */
export function statLines(
  stats: Record<string, StatValue> = {},
  suffix = "",
  note?: string,
): StatLine[] {
  return Object.entries(formatStats(stats as Record<string, number>)).map(([label, value]) => ({
    label,
    value: Array.isArray(value)
      ? value.map((v) => `${v}${suffix}`).join(" ↔ ")
      : text(value) + suffix,
    ...(note && { note }),
  }));
}

/**
 * Percent stats, signed ("+12%"). A lower delay is a faster speed, so those read as one:
 * `attackDelay: -12` is "attack speed +12%".
 */
const SPEED_OF: Record<string, string> = { attackDelay: "attackSpeed", castDelay: "castSpeed" };
export function percentLines(stats: Record<string, StatValue> = {}, perTier = false): StatLine[] {
  return Object.entries(stats).map(([stat, value]) => {
    const flip = stat in SPEED_OF ? -1 : 1;
    const signed = (v: number) => `${v * flip > 0 ? "+" : ""}${trimZeros(String(v * flip))}%`;
    return {
      label: SPEED_OF[stat] ?? stat,
      value: Array.isArray(value) ? value.map(signed).join(" ↔ ") : signed(Number(value)),
      /* A card's percent gains half its tier 1 value per tier */
      ...(perTier && !Array.isArray(value) && { note: `(${signed(Number(value) / 2)}/tier)` }),
    };
  });
}

/** A trigger's chance on a tap and on a full charge, to a tenth of a percent. */
export function chanceRange(percent: number): [number, number] {
  const at = (charge: number) => Math.round(getProcChance(percent, getProcScale(charge)) * 10) / 10;
  return [at(0), at(1)];
}

/**
 * What a pierce does at `level`: how much of its damage an arrow loses from one foe to the next.
 * On a card (`perTier`), how much less each tier loses.
 */
function pierceLines(level: number, perTier: boolean): StatLine[] {
  const percent = (share: number) => `${Math.round(share * 100)}%`;
  const step = getPierceKeep(1) - getPierceKeep(0);
  return [
    {
      label: "falloff",
      value: `-${percent(1 - getPierceKeep(level))}`,
      ...(perTier && { note: `(-${percent(step)}/tier)` }),
    },
  ];
}

/** One line per trigger, copies of the same one merged: their chances added, as they roll. */
export function triggerLines(
  triggers: readonly TriggerDefinition[] = [],
  perTier = false,
): TriggerLine[] {
  return mergeTriggers(triggers).map((t) => ({
    /* Only a buff that grows with its level grows with the gear's tier (a pierce always does) */
    ...(perTier &&
      (t.type === "pierce" || growsWithLevel(buffList[t.name as BuffName])) && { perTier }),
    name: t.name,
    level: t.level,
    chancePercent: Math.round(t.percent * 10) / 10,
    /* A hurt proc rolls as written; only your own hit or shot scales with its charge */
    ...(t.event !== "onHurt" && { chanceRange: chanceRange(t.percent) }),
    when: t.event === "onAttackHit" ? "hit" : t.event === "onShoot" ? "shot" : "hurt",
    stats:
      t.type === "pierce" ? pierceLines(t.level, perTier) : buffLines(t.name, t.level, perTier),
  }));
}

/** "0.50s" reads "0.5s", "1.00s" reads "1s"; whole numbers stay as they are. */
const trimZeros = (value: string) =>
  value.replace(/(\.\d*?)0+(?=\D*$)/, "$1").replace(/\.(?=\D*$)/, "");

/**
 * What buff `name` does at `level`: its duration and stats. On a card (`perTier`), each value
 * that grows with level says by how much per tier. A spell's rank is fixed, so it never does.
 */
export function buffLines(name: string, level: number, perTier = false): StatLine[] {
  const buff = buffList[name as BuffName] as BuffDefinition | undefined;
  if (!buff) return [];
  const { duration, stats, percentStats } = buffAtLevel(buff, level);
  const lines = [...statLines({ duration, ...stats }), ...percentLines(percentStats)];
  if (!perTier) return lines;
  const step = buff.perLevel ?? {};
  const steps = [
    ...statLines({ ...(step.duration && { duration: step.duration }), ...step.stats }),
    ...percentLines(step.percentStats),
  ];
  const note = new Map(
    steps.map(({ label, value }) => [
      `${label}${value.endsWith("%")}`,
      `(${/^[-+]/.test(value) ? "" : "+"}${trimZeros(value)}/tier)`,
    ]),
  );
  return lines.map((line) => {
    const lineNote = note.get(`${line.label}${line.value.endsWith("%")}`);
    return lineNote ? { ...line, note: lineNote } : line;
  });
}
