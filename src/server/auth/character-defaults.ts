import { ItemBuilder, type Dice, type MapName } from "@/content";
import { getBaseStats } from "@/rules/stats";

export const PLAYER_DEFAULT_SPAWN = { roomName: "wildwood" satisfies MapName, x: 1496, y: 2028 };

const STARTING_WEAPONS: Record<string, string> = {
  cleric: "staff",
  mage: "wand",
  warrior: "hatchet",
  rogue: "katar",
};

const STARTING_SPELLS: Record<string, string> = {
  cleric: "lightball",
  mage: "fireball",
  warrior: "flameSlash",
  rogue: "stealth",
};

/** The weapon, spell and dodge a new character of `charClass` starts with, by item key. */
export function startingKit(charClass: string) {
  return { weapon: STARTING_WEAPONS[charClass], spell: STARTING_SPELLS[charClass], dodge: "dodge" };
}

/** What a brand new character of a class starts with, and where it spawns. */
export function getBaseCharacterDefaults({
  dice,
  level = 1,
  charClass,
}: {
  dice: Dice;
  level?: number;
  charClass?: CharClass;
}) {
  const weapon = STARTING_WEAPONS[charClass as string];
  const spell = STARTING_SPELLS[charClass as string];
  return {
    startingWeapon: weapon ? ItemBuilder.buildItem(dice, weapon) : undefined,
    startingSpell: spell ? ItemBuilder.buildItem(dice, spell) : undefined,
    baseStats: getBaseStats({ level, charClass }),
    ...PLAYER_DEFAULT_SPAWN,
  };
}
