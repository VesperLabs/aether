import { itemLinkName, type BuiltItem } from "@/content";
import type { ChatMessageType } from "@/network";
import type { Actor } from "./actor";

/** An item as chat links it: any item, named by its name (or at least its key). */
type Linkable = object;

/** How chat writes an item it links: `[Iron Sword]`. The client matches this to show the link. */
export const itemLink = (item: Linkable) => `[${itemLinkName(item)}]`;

/** `[Iron Sword]`, or `[Small HP Potion] ×3` for more than one. */
export const itemCount = (item: Linkable, amount = 1) =>
  `${itemLink(item)}${amount > 1 ? ` ×${amount}` : ""}`;

/**
 * Tells the player what happened to their items, each named item a link with its rarity. Gains
 * (found, bought, merged) are rewards; losses (sold, dropped) are system lines.
 */
export function sendItemMessage(
  actor: Pick<Actor, "emit">,
  type: Extract<ChatMessageType, "reward" | "system">,
  message: string,
  items: readonly Linkable[],
) {
  actor.emit("message", { type, message, links: items as unknown as BuiltItem[] });
}
