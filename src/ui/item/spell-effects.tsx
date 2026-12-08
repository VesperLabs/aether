import { Fragment, type ReactNode } from "react";
import { describeItem, type ItemDescription } from "@/rules/inventory";
import { type BuiltItem, type CatalogItem } from "@/content";
import { Flex, Text } from "@/ui/kit";
import {
  BODY_ICON,
  BUFF_INDENT,
  ICON_GAP,
  BuffDetails,
  BuffName,
  SectionTitle,
  StatGrid,
  Level,
  StatRows,
  TriggerRows,
  TYPE,
  spellIcon,
} from "./item-lines";
import { ArtIcon } from "./art-icon";

/**
 * What a spell does where it lands: its damage, then the buffs it puts on. `self` is the spell's own
 * name, left off a self-buff (Endurance) whose icon and name already show above.
 */
export const SpellEffects = ({
  effects,
  buffs,
  self,
  title = "Effects",
}: Pick<ItemDescription, "effects" | "buffs"> & { self?: string; title?: string | null }) => {
  if (!effects.length && !buffs.length) return null;
  return (
    <>
      {title && <SectionTitle>{title}</SectionTitle>}
      {effects.length > 0 && (
        <StatGrid>
          <StatRows lines={effects} />
        </StatGrid>
      )}
      {buffs.map((buff) =>
        buff.chancePercent !== undefined ? (
          /* Reads like a weapon's proc, "[icon] Burn I ··· (hit) 25%" */
          <StatGrid key={buff.name}>
            <TriggerRows triggers={[{ ...buff, chancePercent: buff.chancePercent, when: "hit" }]} />
          </StatGrid>
        ) : (
          <Fragment key={buff.name}>
            {buff.name !== self && (
              <BuffName name={buff.name} level={buff.level} sx={{ alignSelf: "flex-start" }} />
            )}
            <StatGrid>
              <BuffDetails lines={buff.stats} />
            </StatGrid>
          </Fragment>
        ),
      )}
    </>
  );
};

/** A row's little icon and its text, on one `body` line. */
const IconLabel = ({ src, children }: { src: string; children: ReactNode }) => (
  /* The icon hangs in the gutter, as a buff's does, so the name lines up with the rows under it */
  <Flex sx={{ alignItems: "center", gap: `${ICON_GAP}px`, minWidth: 0, ml: -BUFF_INDENT }}>
    <ArtIcon src={src} size={BODY_ICON} />
    {children}
  </Flex>
);

/**
 * A spell someone else casts, compact, where its own tooltip can't open (inside a pet's): its icon,
 * name and level as a heading, then what it does, and the buffs it puts on as the spell screen
 * shows them, their icons in the gutter (so its column needs `BUFF_INDENT` of room to its left).
 */
export const SpellSummary = ({ spell }: { spell: CatalogItem }) => {
  const d = describeItem(spell as BuiltItem);
  const buffs = d.buffs.filter((buff) => buff.name !== spell.base);
  return (
    <>
      <StatGrid>
        {/* Its name and level head what it does: no cost */}
        <IconLabel src={spellIcon(spell.base)}>
          <Text sx={{ ...TYPE.body, whiteSpace: "nowrap" }}>
            {d.title}
            {!!d.level && <Level level={d.level} />}
          </Text>
        </IconLabel>
        <StatRows lines={d.effects} />
      </StatGrid>
      {/* Its buffs as the spell screen shows them, icons hanging in the gutter */}
      <SpellEffects effects={[]} buffs={buffs} title={null} />
    </>
  );
};
