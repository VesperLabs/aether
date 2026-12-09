import { useBindings } from "@/client/hud/settings/use-key-bindings";
import { keyFor, type BindAction } from "@/client/input/key-bindings";
import { findSpell, type BuiltItem } from "@/content";
import type { Cooldown, HudCharacter } from "@/client/hud/app/context";
import { CONSUMABLES_BASES, POTION_BASES } from "@/rules/inventory";
import { applyTintToImage, loadCacheImage } from "@/ui";
import { arePropsEqualWithKeys } from "@/ui";
import { isMobile, RomanNumeral } from "@/ui";
import { CooldownTimer, getLatestCooldown } from "./cooldown-timer";
import { ItemTooltip } from "@/ui";
import { SkillButton } from "./skill-button";
import type { ResourceCosts } from "./skill-disc";
import { canAffordCosts, getAbilityCosts } from "@/rules/combat";
import { Box, Flex, Text } from "@/ui";
import React, { memo, useEffect, useState } from "react";
import { isThrowable } from "@/rules/capture";
import { isRollSpell } from "@/rules/movement";

/** An entry of the hero's `abilities`: a spell or an item on the action bar. */
type AbilityItem = BuiltItem;
type Cooldowns = Record<string, Cooldown>;

interface TintedIconLoaderProps {
  cooldowns: Cooldowns;
  slotKey: string;
  item: AbilityItem;
  applyTintAndSetIcon: (item: AbilityItem) => Promise<string>;
  hero: HudCharacter;
}

const TintedIconLoader = ({
  cooldowns,
  slotKey,
  item,
  applyTintAndSetIcon,
  hero,
}: TintedIconLoaderProps) => {
  const bindings = useBindings();
  const boundKey =
    `ability${slotKey}` in bindings.keyboard ? keyFor(`ability${slotKey}` as BindAction) : slotKey;
  const isSpell = item.type === "spell";
  const isPotion = POTION_BASES.includes(item?.base);
  const isConsumable = CONSUMABLES_BASES.includes(item?.base);
  /* Attack-spells (flame slash) swing like the attack button */
  const isSwing = findSpell(item.base)?.delivery.type === "swing";
  /* The dodge rolls on release, unaimed, on its own cooldown alone */
  const isRoll = isRollSpell(findSpell(item.base));
  const cooldown = isPotion ? "potion" : item?.base;
  const [tintedIcon, setTintedIcon] = useState("./assets/icons/blank.png");
  const [hovering, setHovering] = useState(false);
  /* Not `abilities-…`: the abilities panel's slot for the same item uses that, and a tooltip
   * anchors to the first element with its id */
  const tooltipId = `ability-button-${item?.id}`;
  const showTooltip = !isMobile && hovering;

  useEffect(() => {
    const loadTintedIcon = async () => {
      const newTintedIcon = await applyTintAndSetIcon(item);
      setTintedIcon(newTintedIcon);
    };

    loadTintedIcon();
  }, [applyTintAndSetIcon, item]);

  const handleTouchEnd = () => {
    if (isConsumable) {
      return window.dispatchEvent(
        new CustomEvent("HERO_USE_ITEM", { detail: { item, location: "abilities" } }),
      );
    }
    if (isSwing) {
      return window.dispatchEvent(new CustomEvent("HERO_ATTACK"));
    }
    if (isRoll) return window.dispatchEvent(new CustomEvent("HERO_DODGE", { detail: slotKey }));
    return window.dispatchEvent(new CustomEvent("HERO_ABILITY", { detail: slotKey }));
  };

  const handleTouchStart = () => {
    /* Potions and food are used on release (`handleTouchEnd`), never held like an aimed spell:
     * a press taken as one would leave the hero busy, blocking every cast after it */
    if (isRoll || isConsumable) return;
    if (isSwing) {
      return window.dispatchEvent(new CustomEvent("HERO_ATTACK_START", { detail: slotKey }));
    }
    return window.dispatchEvent(new CustomEvent("HERO_AIM_START", { detail: slotKey }));
  };

  /* Spells and balls carry their costs on them, with how they cast */
  const costs: ResourceCosts = isSpell || isThrowable(item?.base) ? getAbilityCosts(item) : {};

  return (
    <Box
      data-tooltip-id={tooltipId}
      /* A drop target: an item dragged on to it takes this ability slot */
      data-location="abilities"
      data-slot-key={slotKey}
      onMouseEnter={() => setHovering(true)}
      onMouseLeave={() => setHovering(false)}
      sx={{
        position: "relative",
        display: "inline-block",
        pointerEvents: "all",
      }}
    >
      <SkillButton
        key={slotKey}
        size={16}
        icon={tintedIcon}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        keyboardKey={boundKey}
        costs={costs}
        disabled={!canAffordCosts(hero?.stats, costs)}
      >
        <CooldownTimer
          cooldown={getLatestCooldown(
            /* The shared spell cooldown holds spells only, never potions or food */
            isSpell && !isRoll ? cooldowns["global"] : undefined,
            cooldowns[cooldown],
            isSwing ? cooldowns["attack"] : undefined,
          )}
        />
        {/* On the icon's bottom-right corner: the 32px icon sits inside 16px of padding */}
        <Text
          sx={{
            bottom: "17px",
            right: "17px",
            position: "absolute",
            fontSize: 0,
            lineHeight: 1,
          }}
        >
          {isSpell ? <RomanNumeral value={item?.rank} /> : item?.amount}
        </Text>
      </SkillButton>
      <ItemTooltip player={hero} item={item} show={showTooltip} tooltipId={tooltipId} />
    </Box>
  );
};

/** The slot's icon, tinted like the item. */
const applyTintAndSetIcon = async (item: AbilityItem) => {
  const isSpell = item.type === "spell";
  const texture = !isSpell ? item?.texture : "spell-" + item.base;
  const iconURL = `./assets/atlas/${item?.type}/${texture}.png`;

  if (item?.tint && iconURL) {
    try {
      const image = await loadCacheImage(iconURL);
      const tintedCanvas = applyTintToImage(image, item?.tint); // Replace "0xFF0000" with the desired tint color
      return tintedCanvas ? tintedCanvas.toDataURL("image/png") : iconURL;
    } catch (error) {
      console.error("Error applying tint to icon:", error);
      return iconURL;
    }
  }

  return iconURL;
};

/**
 * The slot that sits in the skill row (Shift), beside talk and grab, rather than in the column. It
 * is an ability slot like any other: it holds whatever spell is put there, the dodge to begin with.
 */
export const SKILL_ROW_SLOT = "7";

/** One ability slot's button, or nothing while the slot is empty or inactive. */
export const AbilitySlotButton = ({
  hero,
  cooldowns,
  slotKey,
}: {
  hero: HudCharacter;
  cooldowns: Cooldowns;
  slotKey: string;
}) => {
  const item = (hero?.abilities as Record<string, AbilityItem | null> | undefined)?.[slotKey];
  if (!item || !hero.activeItemSlots.includes(slotKey)) return null;
  return (
    <TintedIconLoader
      cooldowns={cooldowns}
      slotKey={slotKey}
      item={item}
      applyTintAndSetIcon={applyTintAndSetIcon}
      hero={hero}
    />
  );
};

export const AbilityButtons = memo(
  ({ hero, cooldowns }: { hero: HudCharacter; cooldowns: Cooldowns }) => {
    const abilities = Object.entries(
      (hero?.abilities || {}) as Record<string, AbilityItem | null>,
    ).filter(
      ([slotKey, _]) => slotKey !== SKILL_ROW_SLOT && hero.activeItemSlots.includes(slotKey),
    );

    return (
      <Flex
        sx={{
          flexDirection: "column",
          gap: 2,
          px: 1,
          justifyContent: "end",
          alignItems: "flex-end",
        }}
      >
        {abilities.map(([slotKey, item]) => (
          <React.Fragment key={slotKey}>
            {item && (
              <TintedIconLoader
                cooldowns={cooldowns}
                slotKey={slotKey}
                item={item}
                applyTintAndSetIcon={applyTintAndSetIcon}
                hero={hero}
              />
            )}
          </React.Fragment>
        ))}
      </Flex>
    );
  },
  arePropsEqualWithKeys([
    "hero.abilities",
    "cooldowns",
    "hero.activeItemSlots",
    "hero.stats",
    "hero.state",
  ]),
);
