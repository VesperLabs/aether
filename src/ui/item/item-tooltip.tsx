import { Fragment } from "react";
import {
  describeItem,
  type DescribableItem,
  type DescribePlayer,
  type ItemDescription,
  type ModLines,
} from "@/rules/inventory";
import { Box, Flex, Text, theme, Tooltip, TooltipContent } from "@/ui/kit";
import {
  BODY_ICON,
  BuffDetails,
  BuffName,
  Level,
  SectionTitle,
  StatGrid,
  StatRows,
  StatSection,
  TriggerRows,
  TYPE,
  spellIcon,
} from "./item-lines";
import { GildedCorners } from "./gilded-corners";
import { GearSlotIcons } from "./gear-slot-icons";
import { Tone } from "./tone";
import { ArtIcon, DEFAULT_ASSET_USER } from "./art-icon";
import { findSpell, resolveAsset, toRoman, type BuiltItem } from "@/content";
import { DeliveryBadge } from "./delivery-badge";

const RESOURCE_ICONS = { mp: "mana", hp: "health" } as const;

/** A card's gear: the slot icons of everything its mod can go in. */
const FitsSection = ({ fits }: { fits: NonNullable<ItemDescription["fits"]> }) => (
  <>
    <SectionTitle>Socket into</SectionTitle>
    <GearSlotIcons types={fits} />
  </>
);

const HINT_STYLE = {
  ...TYPE.meta,
  fontStyle: "italic",
  color: "gray.400",
  textTransform: "none",
  textAlign: "center",
  maxWidth: 200,
  whiteSpace: "normal",
} as const;

/** The art shown by an item's name: a spell's own icon, or the item as the bag shows it. */
const isSpell = (item: DescribableItem) => item.type === "spell" || item.slot === "spell";

function itemArt(item: DescribableItem, player?: DescribePlayer | null) {
  if (isSpell(item)) {
    return item.base ? { src: spellIcon(item.base) } : undefined;
  }
  const wearer = (player as { profile?: object } | null)?.profile ? player : DEFAULT_ASSET_USER;
  const asset = resolveAsset(item as BuiltItem, wearer as Parameters<typeof resolveAsset>[1]);
  return (
    asset && { src: asset.src, rect: asset.previewRect, tint: (item as { tint?: string }).tint }
  );
}

const UNIQUE_GOLD = (theme.colors as unknown as Record<string, string>).unique;

/** One mod slot as a small pixel diamond: hollow while empty, filled once a mod is in it. */
const Diamond = ({ fill }: { fill?: string }) => (
  <Box
    as="span"
    sx={{
      display: "inline-block",
      width: 5,
      height: 5,
      transform: "rotate(45deg)",
      border: "1px solid",
      borderColor: fill ?? "gray.500",
      bg: fill ?? "transparent",
    }}
  />
);

/**
 * What the item's mods add. The title shows its slots as diamonds: a gold one for a unique's own
 * mod, then one per slot, hollow until a mod fills it. Every mod's rows read in the plain stat
 * colours, except the unique's own: every row of it in the diamond's gold, secondary text too.
 */
const ModSection = ({
  mods,
  title = "Mods",
}: {
  mods: ItemDescription["mods"];
  title?: string;
}) => {
  const { fixed, added, slots } = mods;
  const hasLines = (lines?: ModLines) =>
    !!lines && lines.stats.length + lines.triggers.length + (lines.global?.length ?? 0) > 0;
  const filled = hasLines(fixed) || hasLines(added);
  if (!fixed && !filled && !slots.length) return null;
  return (
    <>
      <SectionTitle>
        <Flex as="span" sx={{ alignItems: "center", gap: "5px" }}>
          {title}
          {fixed && <Diamond fill={UNIQUE_GOLD} />}
          {slots.map((filled, i) => (
            <Diamond key={i} fill={filled ? "gray.300" : undefined} />
          ))}
        </Flex>
      </SectionTitle>
      {/* The unique's own mod, all in gold as a worn set's bonus is in green, details too */}
      {filled && fixed && (
        <Tone color={UNIQUE_GOLD}>
          <StatGrid>
            <StatRows lines={fixed.global ?? []} color={UNIQUE_GOLD} />
            <ModRows lines={fixed} color={UNIQUE_GOLD} />
          </StatGrid>
        </Tone>
      )}
      {filled && (
        <StatGrid>
          {/* A weapon's global mods first, then what only its strikes get */}
          <StatRows lines={added.global ?? []} />
          <ModRows lines={added} />
        </StatGrid>
      )}
    </>
  );
};

const ModRows = ({ lines, color }: { lines: ModLines; color?: string }) => (
  <>
    <StatRows lines={lines.stats} color={color} />
    <TriggerRows triggers={lines.triggers} color={color} />
  </>
);

/** Rarities whose tooltip is gilded: all but common. */
const GILDED_RARITIES = ["magic", "rare", "pristine", "unique", "set"];

/** A gilded rarity's own colour, at full strength. */
function gildColor(rarity?: string) {
  if (!rarity || !GILDED_RARITIES.includes(rarity)) return undefined;
  return (theme.colors as unknown as Record<string, string>)[rarity];
}

/** A magic or better item's tooltip is framed in its rarity's colour, arrow and all. */
function gilding(rarity?: string) {
  const gold = gildColor(rarity);
  if (!gold) return undefined;
  return {
    border: `1px solid ${gold}`,
    /* A hard dark line outside the gilding, so it reads on light and busy backgrounds */
    style: { boxShadow: "0 0 0 1px rgba(0, 0, 0, 0.9)" },
  };
}

interface ItemTooltipProps {
  item?: DescribableItem | null;
  /** Checks requirements and the set bonus against this player; omit to show the plain item. */
  player?: DescribePlayer | null;
  tooltipId: string;
  /** Controlled visibility; omit to open on hovering the `data-tooltip-id` anchor. */
  show?: boolean;
  /** A hint of the place's own, under the item's: "One of 2, chosen at random." */
  note?: string;
}

/** The item tooltip, shared by the game HUD and the wiki. */
export const ItemTooltip = ({ item, player, tooltipId, show, note }: ItemTooltipProps) => {
  if (!item) return null;
  const d = describeItem(item, player);
  const setColor = d.set?.active ? "success" : "gray.500";
  const art = itemArt(item, player);

  return (
    <Tooltip id={tooltipId} isOpen={show} {...gilding(d.rarity)}>
      {gildColor(d.rarity) && <GildedCorners color={gildColor(d.rarity)!} rarity={d.rarity!} />}
      <TooltipContent sx={{ px: 2, py: "6px", minWidth: 150 }}>
        <Flex sx={{ alignItems: "center", gap: 2, width: "100%" }}>
          {/* Name and rarity together are 32px tall, the same as the art beside them */}
          {art && (
            /* A spell says how it reaches its victims in the art's corner */
            <DeliveryBadge type={isSpell(item) ? findSpell(item.base)?.delivery.type : undefined}>
              <ArtIcon {...art} size={32} />
            </DeliveryBadge>
          )}
          <Flex sx={{ flexDirection: "column", alignItems: "flex-start" }}>
            <Text sx={TYPE.name}>
              {d.title}
              {!!d.amount && (
                <Text sx={{ ...TYPE.meta, ml: 1, color: "gray.400" }}>×{d.amount}</Text>
              )}
              {!!d.level && <Level level={d.level} />}
            </Text>
            <Text sx={{ ...TYPE.meta, color: d.rarity }}>
              {!!d.tier && `tier ${toRoman(d.tier)} `}
              {d.rarity} {d.kind}
            </Text>
          </Flex>
        </Flex>
        <StatSection title="Cast" lines={d.cast} />
        {/* What it does where it lands: a spell's damage, then the buffs it puts on */}
        {(d.effects.length > 0 || d.buffs.length > 0) && (
          <>
            <SectionTitle>Effects</SectionTitle>
            {d.effects.length > 0 && (
              <StatGrid>
                <StatRows lines={d.effects} />
              </StatGrid>
            )}
            {d.buffs.map((buff) =>
              buff.chancePercent !== undefined ? (
                /* A spell's: reads like a weapon's proc, "[icon] Burn I ··· (hit) 25%" */
                <StatGrid key={buff.name}>
                  <TriggerRows
                    triggers={[{ ...buff, chancePercent: buff.chancePercent, when: "hit" }]}
                  />
                </StatGrid>
              ) : (
                <Fragment key={buff.name}>
                  {/* A self-buff spell (Endurance) already shows its icon and name up top */}
                  {buff.name !== item.base && (
                    <BuffName
                      name={buff.name}
                      level={buff.level}
                      sx={{ alignSelf: "flex-start" }}
                    />
                  )}
                  <StatGrid>
                    <BuffDetails lines={buff.stats} />
                  </StatGrid>
                </Fragment>
              ),
            )}
          </>
        )}
        <StatSection title="Stats" lines={d.stats} />
        {/* A card carries one mod, the one it sockets */}
        <ModSection mods={d.mods} title={d.fits ? "Mod" : "Mods"} />
        {d.fits && <FitsSection fits={d.fits} />}
        {d.requirements.length > 0 && (
          <>
            <SectionTitle>Requires</SectionTitle>
            <StatGrid>
              {d.requirements.map(({ label, value, met }) => (
                <StatRows
                  key={label}
                  lines={[{ label, value }]}
                  color={met ? undefined : "danger"}
                />
              ))}
            </StatGrid>
          </>
        )}
        {d.set && (
          <>
            <SectionTitle color={setColor}>
              {d.set.name}
              {d.set.pieces ? ` (${d.set.pieces})` : ""}
            </SectionTitle>
            {/* Green while worn, the disabled grey while not: every row in it, details too */}
            <Tone color={setColor}>
              <StatGrid>
                <StatRows lines={d.set.stats} color={setColor} />
                <TriggerRows triggers={d.set.triggers} color={setColor} />
              </StatGrid>
            </Tone>
          </>
        )}
        {d.space && (
          <>
            <SectionTitle>Space</SectionTitle>
            <Text sx={TYPE.body}>{`${d.space.used} / ${d.space.total}`}</Text>
          </>
        )}
        {(d.description || d.action || note) && (
          /* Set apart from the sections by space alone, no rule */
          <Flex sx={{ flexDirection: "column", alignItems: "inherit", mt: "10px" }}>
            {d.description && <Text sx={HINT_STYLE}>{d.description}</Text>}
            {d.action && <Text sx={HINT_STYLE}>Double click to {d.action}</Text>}
            {note && <Text sx={HINT_STYLE}>{note}</Text>}
          </Flex>
        )}
        {/* What it costs, in a lighter pill of its own rather than under another rule */}
        <Flex
          sx={{
            ...TYPE.body,
            alignItems: "center",
            gap: 3,
            mt: "8px",
            px: 2,
            py: "2px",
            borderRadius: 999,
            /* Pressed in: light catches the rim all round, which casts a soft shadow inside */
            background:
              "linear-gradient(to bottom, rgba(0, 0, 0, 0.32), rgba(255, 255, 255, 0.11))",
            boxShadow: "0 0 0 1px rgba(255, 255, 255, 0.1), inset 0 3px 5px rgba(0, 0, 0, 0.58)",
          }}
        >
          <Flex sx={{ alignItems: "center", gap: 1 }}>
            <ArtIcon src="./assets/icons/gold.png" size={BODY_ICON} />
            {d.cost}
          </Flex>
          {d.resourceCosts.map(({ resource, amount }) => (
            <Flex key={resource} sx={{ alignItems: "center", gap: 1 }}>
              <ArtIcon src={`./assets/icons/${RESOURCE_ICONS[resource]}.png`} size={BODY_ICON} />-
              {amount}
            </Flex>
          ))}
        </Flex>
      </TooltipContent>
    </Tooltip>
  );
};
