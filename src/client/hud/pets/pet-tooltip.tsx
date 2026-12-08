import { Fragment } from "react";
import { getCatalogItem, type ActorDefinition } from "@/content";
import { petExp, petLevel, type PetSlot, type SavedPet } from "@/rules/capture";
import { formatStats } from "@/rules/stats";
import { petActor, petStats, type PetVitals } from "./pet-vitals";
import { Bar } from "@/client/hud/status/stat-bar";
import {
  ActorSprite,
  BUFF_INDENT,
  Flex,
  Grid,
  Icon,
  SectionTitle,
  SpellSummary,
  StatGrid,
  StatRows,
  resourceHex,
  theme,
  Text,
  Tooltip,
  TooltipContent,
  TYPE,
} from "@/ui";

/** The stats a pet's tooltip lists, in order: what matters in a fight (mp pays for its spells). */
const SHOWN_STATS = [
  "maxHp",
  "maxMp",
  "minDamage",
  "maxDamage",
  "defense",
  "attackDelay",
  "critChance",
  "dodgeChance",
] as const;

/** The colors of the HP, MP and exp bars, as the HUD's own. */
const PIE_COLORS = {
  hp: theme.colors.red[700],
  mp: resourceHex("mp"),
  exp: theme.colors.purple[400],
};

/** A tooltip row; one that fills (HP, MP, exp) is shown as a bar by the name instead. */
interface PetLine {
  label: string;
  value: string;
  pie?: { share: number; color: string };
}

/** Max HP and MP rows read as now over max, when they're known. */
const LIVE_ROWS = { maxHp: ["hp", "maxHp"], maxMp: ["mp", "maxMp"] } as const;

/**
 * A pet's stats as tooltip rows: at its level, before any buffs. With its `vitals`, its max HP and
 * MP rows read as now over max. No MP row for a pet with none.
 */
function statLines(actor: ActorDefinition, pet: SavedPet, vitals?: PetVitals): PetLine[] {
  const stats = petStats(actor, pet);
  const shown = Object.fromEntries(
    SHOWN_STATS.filter(
      (key) => stats[key] !== undefined && (key !== "maxMp" || stats[key] > 0),
    ).map((key) => [key, stats[key]]),
  );
  return Object.entries(formatStats(shown)).map(([label, value]) => {
    const live = vitals && LIVE_ROWS[label as keyof typeof LIVE_ROWS];
    return live
      ? {
          label: live[0],
          value: `${Math.round(vitals[live[0]])} / ${Math.round(vitals[live[1]])}`,
          pie: { share: vitals[live[0]] / vitals[live[1]], color: PIE_COLORS[live[0]] },
        }
      : { label, value: Array.isArray(value) ? value.join(" ↔ ") : String(value) };
  });
}

/** How far into its level a pet is, as a row: "exp 40 / 120". */
function expLine(pet: SavedPet, actorLevel: number): PetLine {
  const { exp, maxExp } = petExp(pet, actorLevel);
  return {
    label: "exp",
    value: `${Math.floor(exp)} / ${maxExp}`,
    pie: { share: exp / maxExp, color: PIE_COLORS.exp },
  };
}

/** How wide each bar of the frame by the name is. */
const VITAL_BAR_WIDTH = 56;

/**
 * HP, MP and exp as a little unit frame beside the name, a party plate's in small: one row each,
 * its name, its bar and its value, on a grid so the bars line up whatever the labels' widths.
 */
const VitalFrame = ({ lines }: { lines: PetLine[] }) => (
  <Grid
    sx={{
      ml: "auto",
      gridTemplateColumns: `auto ${VITAL_BAR_WIDTH}px auto`,
      columnGap: "4px",
      rowGap: "2px",
      alignItems: "center",
    }}
  >
    {lines.map(({ label, value, pie }) => (
      <Fragment key={label}>
        {/* Both sides hug the bar: the label right-aligned, the value left */}
        <Text
          sx={{
            ...TYPE.meta,
            color: "gray.400",
            textTransform: "uppercase",
            lineHeight: 1,
            textAlign: "right",
          }}
        >
          {label}
        </Text>
        <Bar
          width={VITAL_BAR_WIDTH}
          height={6}
          color={pie!.color}
          min={Math.round(Math.max(0, Math.min(1, pie!.share)) * 100)}
          max={100}
          showText={false}
        />
        <Text sx={{ ...TYPE.meta, lineHeight: 1, whiteSpace: "nowrap" }}>{value}</Text>
      </Fragment>
    ))}
  </Grid>
);

/** The elements a pet's resistances are shown for, as the wiki's mob pages show them. */
const ELEMENTS = ["fire", "water", "earth", "light"] as const;

/** Its resistances in one row: each element's icon, with how much less of it the pet takes under it. */
const Resistances = ({ stats }: { stats: Record<string, number | undefined> }) => (
  <Flex sx={{ justifyContent: "space-between", width: "100%", gap: 1 }}>
    {ELEMENTS.map((element) => (
      <Flex key={element} sx={{ flexDirection: "column", alignItems: "center" }}>
        {/* At its native 24px; the art sits in transparent padding, so pull the number up */}
        <Icon
          icon={`./assets/icons/elements/${element}.png`}
          size={24}
          sx={{ flexShrink: 0, mb: "-3px" }}
        />
        <Text sx={{ ...TYPE.meta, fontWeight: "bold" }}>
          {Math.round(stats[`${element}Resistance`] ?? 0)}%
        </Text>
      </Flex>
    ))}
  </Flex>
);

/** The spells a pet casts, as catalog items. */
const spellsOf = (actor: ActorDefinition) =>
  Object.values(actor.abilities ?? {}).flatMap((ref) => {
    const item = getCatalogItem(ref);
    return item ? [item] : [];
  });

/** A column of the tooltip: stats on the left, resistances and spells on the right. */
const COLUMN = { flexDirection: "column", alignItems: "flex-start", minWidth: 150 } as const;

/**
 * A pet slot's tooltip, styled as an item's: its art, name and level with its HP, MP and exp bars
 * beside them, then its stats beside its resistances and spells (if it has any).
 */
export const PetTooltip = ({
  tooltipId,
  slot,
  pet,
  vitals,
}: {
  tooltipId: string;
  slot: PetSlot;
  pet: SavedPet;
  vitals?: PetVitals;
}) => {
  const actor = petActor(pet);
  if (!actor) return null;
  const actorLevel = actor.baseStats.level;
  /* HP, MP, then exp, as the bars and pies run */
  const lines = [...statLines(actor, pet, vitals), expLine(pet, actorLevel)];
  const vitalLines = lines.filter((line) => line.pie);
  const statOnly = lines.filter((line) => !line.pie);
  const spells = spellsOf(actor);
  const resists = (
    <>
      <SectionTitle>Resists</SectionTitle>
      <Resistances stats={petStats(actor, pet)} />
    </>
  );
  return (
    <Tooltip id={tooltipId}>
      <TooltipContent sx={{ px: 2, py: "6px", minWidth: 150 }}>
        <Flex sx={{ alignItems: "center", gap: 2, width: "100%" }}>
          <ActorSprite name={pet.name} tint={pet.tint} size={32} />
          <Flex sx={{ flexDirection: "column", alignItems: "flex-start" }}>
            <Text sx={TYPE.name}>
              {actor.profile.userName}
              <Text sx={{ ...TYPE.meta, ml: 1, color: "gray.400" }}>
                Lv. {petLevel(pet, actorLevel)}
              </Text>
            </Text>
            <Text sx={{ ...TYPE.meta, color: "gray.400" }}>
              {slot === "active" ? "Active pet" : "Stored pet"}
            </Text>
          </Flex>
          {/* What fills and drains, beside the name: HP, MP and exp */}
          <VitalFrame lines={vitalLines} />
        </Flex>
        {/* Stats down the left, with resistances under them when spells take the right */}
        <Flex sx={{ gap: 3, width: "100%", alignItems: "flex-start" }}>
          <Flex sx={{ ...COLUMN, flex: 1 }}>
            <SectionTitle>Stats</SectionTitle>
            <StatGrid>
              <StatRows lines={statOnly} />
            </StatGrid>
            {spells.length > 0 && resists}
          </Flex>
          {spells.length > 0 ? (
            /* Room on its left for the spells' icons, which hang in the gutter */
            <Flex sx={{ ...COLUMN, flex: 1, pl: `${BUFF_INDENT}px` }}>
              <SectionTitle>Spells</SectionTitle>
              {/* Each spell a little block of its own, set apart by space */}
              <Flex sx={{ flexDirection: "column", gap: "8px", width: "100%" }}>
                {spells.map((spell) => (
                  <Flex key={spell.key} sx={{ flexDirection: "column", width: "100%" }}>
                    <SpellSummary spell={spell} />
                  </Flex>
                ))}
              </Flex>
            </Flex>
          ) : (
            <Flex sx={{ ...COLUMN, flex: 1 }}>{resists}</Flex>
          )}
        </Flex>
      </TooltipContent>
    </Tooltip>
  );
};
