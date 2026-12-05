import { buffIcon } from "../buffs/buff-icon";
import type { buffList } from "../buffs/buff-list";
import { iconList } from "./icon-list";

type IconName = (typeof iconList)[number]["name"] extends `icon-${infer N}` ? N : never;

/** Friendlier codes for UI icons in a speech bubble: `&coin` draws the gold icon. */
const BUBBLE_ICON_ALIASES = {
  coin: "gold",
  quest: "quests",
  heart: "health",
  sword: "attack",
} as const satisfies Record<string, IconName>;

/** An icon code a speech bubble draws after `&`: a UI icon, an alias for one, or a buff (`&rest`). */
export type BubbleIcon = IconName | keyof typeof BUBBLE_ICON_ALIASES | keyof typeof buffList;

/**
 * The textures `&code` in a speech bubble may draw, best first: a UI icon (`&bag`, `&coin`), else
 * a buff's or spell's (`&poison`).
 */
export function bubbleIconKeys(code: string): string[] {
  const alias = BUBBLE_ICON_ALIASES[code as keyof typeof BUBBLE_ICON_ALIASES];
  return [`icon-${alias ?? code}`, buffIcon(code)];
}
