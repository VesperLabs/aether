import { doorDistances } from "@/rules/movement";
import { pickZone, zoneLevel } from "@/rules/npc-behavior";
import type { NpcSenses } from "@/rules/npc-behavior";
import type { Npc } from "./npc";
import type { ServerWorld } from "./server-world";

/*
 * The `quest` behavior's eyes: which quest an NPC takes, what it must hunt for it, and where to go
 * to turn it in. Only kill (`bounty`) quests for now: those it can finish by hunting.
 */

type QuestData = {
  id: string;
  level?: number;
  objectives?: { type: string; monster?: string }[];
};

/** What it is after on its quest, as of this sensing. */
export interface QuestPlan {
  /** A keeper in its room to take a quest from or turn one in to. */
  giver?: NpcSenses["quest"];
  /** The mobs its quest still needs killed: its hunt goes after these first. */
  prey: string[];
  /**
   * A room to head for: where its prey lives, where its finished quest's giver is, where a quest
   * it can take is offered, or else a map at its level.
   */
  headTo?: string;
  /** It's in a map at its level with nothing to take: it stays and hunts, rather than roam off. */
  settled?: boolean;
}

/** How far over its level a quest it takes may be. */
const QUEST_LEVEL_REACH = 1;

const isBountyOnly = (quest: QuestData) =>
  !!quest.objectives?.length && quest.objectives.every((o) => o.type === "bounty" && o.monster);

/** The keepers anywhere who hand out `questId`. */
function giversOf(world: ServerWorld, questId: string) {
  return Object.values(world.npcs).filter((keeper) =>
    keeper.services?.quests?.some((q: QuestData | undefined) => q?.id === questId),
  );
}

/** A room where a live one of these mobs is, nearest the NPC's own (its own first). */
function roomWith(npc: Npc, names: readonly string[]) {
  const rooms = new Set<string>();
  for (const other of Object.values(npc.world.npcs)) {
    if (names.includes(other.name) && !other.state.isDead && !other.state.isAway) {
      rooms.add(other.room.name);
    }
  }
  return rooms.has(npc.room.name) ? npc.room.name : [...rooms][0];
}

/** What a questing NPC should do next: take a quest, hunt for it, or bring it back. */
export function senseQuest(npc: Npc): QuestPlan {
  const { world } = npc;
  const active = (npc.quests ?? []).find((record) => !record.isCompleted);
  if (active) {
    const quest = world.quests?.[active.questId] as QuestData | undefined;
    const status = quest && npc.getPlayerQuestStatus(quest as never);
    if (!quest || !status) return { prey: [] };
    if (status.isReady) {
      const givers = giversOf(world, quest.id);
      const here = givers.find((keeper) => keeper.room.name === npc.room.name);
      if (here)
        return {
          prey: [],
          giver: { id: here.id, x: here.x, y: here.y, questId: quest.id, turnIn: true },
        };
      return { prey: [], headTo: givers[0]?.room.name };
    }
    const prey = (quest.objectives ?? [])
      .filter((objective, i) => objective.type === "bounty" && !status.objectives?.[i]?.isReady)
      .map((objective) => objective.monster as string);
    const room = roomWith(npc, prey);
    return { prey, headTo: room !== npc.room.name ? room : undefined };
  }
  /* No quest: the nearest keeper with one it can take and hasn't done, this map first */
  const hops = doorDistances(world.doors, npc.room.name);
  let best: { keeper: Npc; questId: string; hops: number; distance: number } | undefined;
  for (const keeper of Object.values(world.npcs)) {
    const away = hops[keeper.room.name];
    if (away === undefined || keeper.state.isDead) continue;
    for (const quest of (keeper.services?.quests ?? []) as (QuestData | undefined)[]) {
      if (!quest || !canTake(npc, quest)) continue;
      const distance = Math.hypot(keeper.x - npc.x, keeper.y - npc.y);
      if (!best || away < best.hops || (away === best.hops && distance < best.distance)) {
        best = { keeper, questId: quest.id, hops: away, distance };
      }
    }
  }
  if (best && best.hops === 0) {
    const { keeper, questId } = best;
    return { prey: [], giver: { id: keeper.id, x: keeper.x, y: keeper.y, questId, turnIn: false } };
  }
  if (best) return { prey: [], headTo: best.keeper.room.name };
  /* Nothing to take anywhere: it levels in a map that suits it */
  const zone = pickZone(npc.stats.level, zoneLevels(world), hops);
  if (!zone || zone === npc.room.name) return { prey: [], settled: !!zone };
  return { prey: [], headTo: zone };
}

/** A kill quest at most a level over its own that it hasn't taken before. */
function canTake(npc: Npc, quest: QuestData) {
  if (!isBountyOnly(quest) || npc.getPlayerQuestStatus(quest as never)) return false;
  return (quest.level ?? 1) <= npc.stats.level + QUEST_LEVEL_REACH;
}

/** Each map's level, from the wild mobs placed there; rated once, as placements don't change. */
const zoneCache = new WeakMap<ServerWorld, Record<string, number>>();

function zoneLevels(world: ServerWorld) {
  const cached = zoneCache.get(world);
  if (cached) return cached;
  const byRoom: Record<string, number[]> = {};
  for (const mob of Object.values(world.npcs)) {
    const isWildMob =
      !mob.talks && !mob.state.ownerId && !mob.state.isCheatSpawned && !mob.behaviors?.hunt;
    if (!isWildMob || mob.behaviors?.fight === false) continue;
    (byRoom[mob.room.name] ??= []).push(mob.baseStats.level);
  }
  const levels: Record<string, number> = {};
  for (const [room, mobLevels] of Object.entries(byRoom)) {
    const level = zoneLevel(mobLevels);
    if (level !== undefined) levels[room] = level;
  }
  zoneCache.set(world, levels);
  return levels;
}
