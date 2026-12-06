import { memo, type ReactNode } from "react";
import { convertMsToS, roundStat } from "@/rules/stats";
import { REST_TICK_MS, restHealPerTick } from "@/rules/buffs";
import { ColumnTitle, SectionTitle, StatRow } from "@/ui/item";
import {
  arePropsEqualWithKeys,
  Box,
  Flex,
  Icon,
  Menu,
  MenuHeader,
  resourceToken,
  Text,
  Tooltip,
} from "@/ui/kit";
import type { CharacterMenuProps } from "./menu-props";
import { STAT_HINTS, type StatHint } from "./stat-hints";

type Stats = NonNullable<CharacterMenuProps["player"]>["stats"];

/** Narrow enough for three columns on a phone held sideways, two upright. */
const COLUMN_MIN = 136;
/** Never wider, so a wide screen doesn't stretch the rows into long empty leaders. */
const COLUMN_MAX = 200;
/** A size up from a tooltip's rows: this is a screen to read, not a hover. */
const ROW_TYPE = { fontSize: 2, lineHeight: "20px" };
/** Labels in the menu's own white: its wood is too light for grey. Values are the bold ones. */
const LABEL = "text";
/** Section titles: a very light grey, a step back from the white rows. */
const TITLE = "gray.200";
/** The DMG and RES columns of the elements table: wide enough for "12–34", and for its title between little lines. */
const CELL = 56;
/** The element icons' own size: shown whole and unscaled, so no pixel is cut or smeared. */
const ELEMENT_ICON = 24;

/** The one tooltip every row opens: it says what the hovered stat does. */
const HINT_TOOLTIP = "menu-stats-hint";
/** Wide enough for two short lines, so a hint never runs across the screen. */
const HINT_WIDTH = 240;

/** What hovering a row shows: its stat's hint, in the shared tooltip. */
const hintAnchor = (hint: StatHint) => ({
  "data-tooltip-id": HINT_TOOLTIP,
  "data-tooltip-content": STAT_HINTS[hint],
});

const Short = ({ label }: { label: string }) => (
  <Text sx={{ ...ROW_TYPE, color: LABEL }}>{label}</Text>
);

const row = (label: string, value: ReactNode, hint: StatHint) => (
  /* The whole row opens its hint, leader and value too, so it's easy to hover */
  <Box key={label} {...hintAnchor(hint)}>
    <StatRow
      type={ROW_TYPE}
      /* Every label and value styled here, so none falls back to the tooltip's smaller grey */
      label={<Short label={label} />}
      value={
        typeof value === "string" ? (
          <Text sx={{ ...ROW_TYPE, fontWeight: "bold" }}>{value}</Text>
        ) : (
          value
        )
      }
    />
  </Box>
);

/** A value in a fixed-width cell, centred under its column's title, so the columns line up. */
const Cell = ({ children, muted }: { children: ReactNode; muted?: boolean }) => (
  <Text
    sx={{
      ...ROW_TYPE,
      width: CELL,
      textAlign: "center",
      fontWeight: muted ? "normal" : "bold",
      color: muted ? LABEL : undefined,
    }}
  >
    {children}
  </Text>
);

/** Each element, with its icon in `assets/icons/elements/`; holy can't be resisted. */
const ELEMENTS = ["fire", "water", "earth", "light", "holy"] as const;

const Elements = ({ stats }: { stats: Stats }) => {
  const s = stats as unknown as Record<string, number | undefined>;
  return (
    <>
      <Flex sx={{ justifyContent: "flex-end", mb: "2px" }}>
        <ColumnTitle color={TITLE} width={CELL}>
          Dmg
        </ColumnTitle>
        <ColumnTitle color={TITLE} width={CELL}>
          Res
        </ColumnTitle>
      </Flex>
      {ELEMENTS.map((name) => {
        const title = name[0].toUpperCase() + name.slice(1);
        const resistance = s[`${name}Resistance`];
        return (
          <Flex
            key={name}
            {...hintAnchor(name)}
            sx={{ alignItems: "center", height: ELEMENT_ICON }}
          >
            <Box sx={{ flex: 1, display: "flex", alignItems: "center", gap: 1 }}>
              <Icon icon={`./assets/icons/elements/${name}.png`} size={ELEMENT_ICON} />
              <Short label={title} />
            </Box>
            <Cell>
              {s[`min${title}Damage`] ?? 0}–{s[`max${title}Damage`] ?? 0}
            </Cell>
            <Cell muted={resistance === undefined}>
              {resistance === undefined ? "—" : `${resistance.toFixed(0)}%`}
            </Cell>
          </Flex>
        );
      })}
    </>
  );
};

/** A titled block that stays whole: the column flow moves it, never splits it. */
const Section = ({ title, children }: { title: string; children: ReactNode }) => (
  <Box sx={{ breakInside: "avoid", pb: 2 }}>
    <SectionTitle color={TITLE}>{title}</SectionTitle>
    {children}
  </Box>
);

/** The character's numbers, laid out like an item tooltip: titled sections of dotted rows. */
export const MenuStats = memo(
  ({ player, isOpen, setIsOpen, nextHand }: CharacterMenuProps) => {
    /* Dual-wielding, each hand swings with its own weapon's damage, speed and crit: show the next */
    const stats =
      nextHand === "handLeft" && player?.offHandStats ? player.offHandStats : player?.stats;
    if (!stats) return null;
    return (
      <Menu sx={{ display: isOpen ? "flex" : "none" }}>
        <Tooltip id={HINT_TOOLTIP} style={{ maxWidth: HINT_WIDTH }} />
        <MenuHeader icon={`./assets/icons/stats.png`} onClick={() => setIsOpen(false)}>
          Stats
        </MenuHeader>
        {/* Sections flow down balanced columns, as many as fit, so a phone never shows a
            short column beside a tall one with a hole under it */}
        <Box
          sx={{
            width: "100%",
            maxWidth: 3 * COLUMN_MAX + 4 * 16,
            mx: "auto",
            /* Clear of the menu's edges, as its other panels sit */
            px: 3,
            boxSizing: "border-box",
            columnWidth: COLUMN_MIN,
            columnCount: 3,
            columnGap: 3,
            "& > :first-of-type > :first-of-type": { mt: 0 },
          }}
        >
          <Section title="Attributes">
            {row("Strength", String(stats.strength), "strength")}
            {row("Dexterity", String(stats.dexterity), "dexterity")}
            {row("Intelligence", String(stats.intelligence), "intelligence")}
            {row("Vitality", String(stats.vitality), "vitality")}
          </Section>
          <Section title="Offense">
            {row("Damage", `${roundStat(stats.minDamage)}–${roundStat(stats.maxDamage)}`, "damage")}
            {row("Spell power", String(stats.spellPower), "spellPower")}
            {row("Crit chance", `${stats.critChance?.toFixed(1)}%`, "critChance")}
            {row("Crit multiplier", `${stats.critMultiplier?.toFixed(1)}x`, "critMultiplier")}
            {row("Armor pierce", String(stats.armorPierce), "armorPierce")}
            {row("Accuracy", String(stats.accuracy), "accuracy")}
          </Section>
          <Section title="Defense">
            {row("Defense", String(stats.defense), "defense")}
            {row("Dodge chance", `${stats.dodgeChance?.toFixed(1)}%`, "dodgeChance")}
            {row("Block chance", `${stats.blockChance?.toFixed(1)}%`, "blockChance")}
          </Section>
          <Section title="Regen">
            {row(
              "HP · MP",
              <Text sx={{ ...ROW_TYPE, fontWeight: "bold" }}>
                <Text sx={{ color: "danger" }}>
                  +{restHealPerTick(stats)}/{convertMsToS(REST_TICK_MS)}
                </Text>{" "}
                <Text sx={{ color: resourceToken("mp") }}>+{roundStat(stats.regenMp)}/s</Text>{" "}
              </Text>,
              "regen",
            )}
          </Section>
          <Section title="Speed">
            {row("Attack delay", String(convertMsToS(stats.attackDelay)), "attackDelay")}
            {row("Charge speed", `+${roundStat(stats.chargeSpeed ?? 0)}%`, "chargeSpeed")}
            {row("Cast delay", String(convertMsToS(stats.castDelay)), "castDelay")}
            {row("Walk speed", String(Math.round(stats.walkSpeed)), "walkSpeed")}
          </Section>
          <Section title="Elements">
            <Elements stats={stats} />
          </Section>
          <Section title="Loot">
            {row("Magic find", `${roundStat(stats.magicFind)}%`, "magicFind")}
            {row("Exp gain", `+${roundStat(stats.expGain ?? 0)}%`, "expGain")}
          </Section>
        </Box>
      </Menu>
    );
  },
  arePropsEqualWithKeys(["isOpen", "player.stats", "player.offHandStats", "nextHand"]),
);
