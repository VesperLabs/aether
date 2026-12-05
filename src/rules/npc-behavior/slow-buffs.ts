import { buffList } from "@/content";
import type { ActiveBuff } from "@/rules/buffs";

/*
 * Buffs that slow their wearer's walk (stealth). An NPC with somewhere to be (an adventurer whose
 * party is moving or in another room) never puts one on out of a fight, and drops one it wears.
 */

/** Whether the buff `name` slows whoever wears it. */
export function slowsWalking(name: string | undefined): boolean {
  if (!name || !Object.hasOwn(buffList, name)) return false;
  const buff = buffList[name as keyof typeof buffList] as { percentStats?: { walkSpeed?: number } };
  return (buff.percentStats?.walkSpeed ?? 0) < 0;
}

/** The slowing buff it should drop now: one it wears while it has somewhere to be, out of a fight. */
export function slowBuffToDrop(input: {
  buffs: ActiveBuff[];
  isOnTheMove?: boolean;
  inFight: boolean;
}): string | undefined {
  if (!input.isOnTheMove || input.inFight) return undefined;
  return input.buffs.find((buff) => !buff.isExpired && slowsWalking(buff.name))?.name;
}
