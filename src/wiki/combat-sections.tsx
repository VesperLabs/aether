import {
  getCatalogItem,
  itemLinkName,
  readRef,
  resolveAsset,
  type ActorDefinition,
} from "@/content";
import { getNpcTemper, type NpcTemper } from "@/rules/npc-behavior";
import { Box, Flex, Text } from "@/ui";
import { CARD_COLORS, SpriteFace } from "./card-pool";
import { Divider, PAPER } from "./paper";
import { DottedLine } from "./leader";
import { ItemHover, ROW_STYLE } from "./stat-row";

/** Does it fight on its own terms: loot to drop, or its own way of fighting? */
export const fights = (actor: ActorDefinition) => Boolean(actor.drops || actor.behaviors?.fight);

/** Each temper's word on the level line, and its colour: red for danger, green for none. */
const TEMPERS: Record<NpcTemper, { label: string; color: string }> = {
  hostile: { label: "hostile", color: "#b91c1c" },
  fightsBack: { label: "fights back", color: "#b45309" },
  skittish: { label: "skittish", color: "#15803d" },
  harmless: { label: "harmless", color: "#15803d" },
};

/** "· hostile" after a mob's level line: how it treats you. Keepers, who talk, go without. */
export const TemperTag = ({ actor }: { actor: ActorDefinition }) => {
  if (actor.dialogues) return null;
  const { label, color } = TEMPERS[getNpcTemper(actor)];
  return (
    <Box as="span" sx={{ color }}>
      {" "}
      · {label}
    </Box>
  );
};

/** "· boss" after a boss's level line, in the orange its name has in the game. */
export const BossTag = ({ actor }: { actor: ActorDefinition }) =>
  actor.boss ? (
    <Box as="span" sx={{ color: "#c2410c", fontWeight: 700 }}>
      {" "}
      · boss
    </Box>
  ) : null;

/** The opt-in behaviors, in the words the level line uses. */
const OPT_IN_TAGS = [
  ["grow", "grows"],
  ["loot", "loots"],
  ["trade", "trades"],
  ["travel", "travels"],
  ["summon", "summons"],
] as const;

/** "· loots · travels" after the level line, for actors that opt into more than fighting. */
export const OptInTags = ({ actor }: { actor: ActorDefinition }) => (
  <>
    {OPT_IN_TAGS.filter(([id]) => actor.behaviors?.[id]).map(([id, tag]) => (
      <Box as="span" key={id} sx={{ color: PAPER.muted }}>
        {" "}
        · {tag}
      </Box>
    ))}
  </>
);

/** What a fighter leaves behind. */
export const DropsSection = ({ actor }: { actor: ActorDefinition }) =>
  actor.drops ? (
    <>
      <Divider label="Drops" />
      <Drops drops={actor.drops} />
    </>
  ) : null;

/** What the monster drops, each in its rarity colour with its 1-in-N chance. */
const Drops = ({ drops }: { drops: NonNullable<ActorDefinition["drops"]> }) => (
  <Box sx={{ textAlign: "left", fontSize: 1 }}>
    {!drops.length && <Text sx={{ color: PAPER.muted, fontStyle: "italic" }}>Nothing</Text>}
    {drops.map((drop) => {
      const { key } = readRef(drop.item);
      const item = getCatalogItem(key);
      const asset = item && resolveAsset(item, { profile: { race: "human", gender: "female" } });
      return (
        <Flex key={key} sx={{ ...ROW_STYLE, gap: 1 }}>
          <DottedLine
            label={
              item ? (
                <ItemHover item={item}>
                  <Flex sx={{ width: 24, height: 24, flexShrink: 0, justifyContent: "center" }}>
                    {asset && (
                      <SpriteFace asset={asset} tint={item.tint} size={24} pixelScale={1} />
                    )}
                  </Flex>
                  {/* The name, not the sprite, is what the dots line up with */}
                  <Text
                    sx={{
                      alignSelf: "baseline",
                      color: CARD_COLORS[item.rarity] ?? CARD_COLORS.common,
                      fontWeight: 600,
                    }}
                  >
                    {itemLinkName(item)}
                  </Text>
                </ItemHover>
              ) : (
                <Text>{key}</Text>
              )
            }
            value={
              <Text sx={{ color: PAPER.muted, whiteSpace: "nowrap" }}>1 in {drop.chance}</Text>
            }
          />
        </Flex>
      );
    })}
  </Box>
);
