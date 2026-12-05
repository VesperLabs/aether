/** Who may take a drop: its owners first, then anyone. Gold is always anyone's, and parties share it. */
import { GOLD_TYPE } from "./gold";

/** Milliseconds a kill's item drops are for its owners only, before anyone may take them. */
export const LOOT_OWNER_TIME = 5000;

/** The part of a drop that ownership reads. */
export interface OwnedLoot {
  item?: { type?: string } | null;
  /** Who may take it first: the killer and their party in the room. None: anyone. */
  ownerIds?: readonly string[];
  dropTime: number;
}

/** Whether `grabberId` may take `loot` at `now`. */
export function canTakeLoot(loot: OwnedLoot, grabberId: string, now: number): boolean {
  if (loot.item?.type === GOLD_TYPE) return true;
  if (!loot.ownerIds?.length || loot.ownerIds.includes(grabberId)) return true;
  return now - loot.dropTime >= LOOT_OWNER_TIME;
}

/**
 * Splits `amount` gold evenly among `ids`, whole coins only. The first (whoever grabbed it) gets
 * what doesn't divide. Ids that get nothing are left out.
 */
export function splitGold(
  amount: number,
  ids: readonly string[],
): { id: string; amount: number }[] {
  if (!ids.length) return [];
  const share = Math.floor(amount / ids.length);
  const rest = amount - share * ids.length;
  return ids
    .map((id, i) => ({ id, amount: share + (i === 0 ? rest : 0) }))
    .filter((part) => part.amount > 0);
}
