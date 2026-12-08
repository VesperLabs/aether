import { buffList } from "@/content";
import type { ActiveBuff } from "@/rules/buffs";

/*
 * Buffs that slow their wearer's walk (stealth). An NPC with somewhere to be (an adventurer whose
 * party is moving or in another room) never puts one on out of a fight, and drops one it wears.
 */

/** How a party adventurer keeps up with its player. */
export interface FollowPace {
  /** Its player is far ahead or in another room: it drops buffs that slow it, out of a fight. */
  isOnTheMove?: boolean;
  /** Its player is sneaking about: it goes into stealth too as soon as it can. */
  leadSneaking?: boolean;
}

/** Whether the buff `name` slows whoever wears it. */
export function slowsWalking(name: string | undefined): boolean {
  if (!name || !Object.hasOwn(buffList, name)) return false;
  const buff = buffList[name as keyof typeof buffList] as { percentStats?: { walkSpeed?: number } };
  return (buff.percentStats?.walkSpeed ?? 0) < 0;
}

/**
 * The slowing buff it should drop now: one it wears once it falls far behind its player, out of a
 * fight, unless the player sneaks too.
 */
export function slowBuffToDrop(input: {
  buffs: ActiveBuff[];
  isOnTheMove?: boolean;
  leadSneaking?: boolean;
  inFight: boolean;
}): string | undefined {
  if (!input.isOnTheMove || input.leadSneaking || input.inFight) return undefined;
  return input.buffs.find((buff) => !buff.isExpired && slowsWalking(buff.name))?.name;
}
