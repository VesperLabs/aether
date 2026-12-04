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
  /** A room to head for: where its prey lives, or where its finished quest's giver is. */
  headTo?: string;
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
  /* No quest: the nearest keeper here with one it can take and hasn't done */
  let best: { keeper: Npc; questId: string; distance: number } | undefined;
  for (const keeper of Object.values(world.npcs)) {
    if (keeper.room.name !== npc.room.name || keeper.state.isDead) continue;
    for (const quest of (keeper.services?.quests ?? []) as (QuestData | undefined)[]) {
      if (!quest || !isBountyOnly(quest) || npc.getPlayerQuestStatus(quest as never)) continue;
      if ((quest.level ?? 1) > npc.stats.level + QUEST_LEVEL_REACH) continue;
      const distance = Math.hypot(keeper.x - npc.x, keeper.y - npc.y);
      if (!best || distance < best.distance) best = { keeper, questId: quest.id, distance };
    }
  }
  if (!best) return { prey: [] };
  const { keeper, questId } = best;
  return { prey: [], giver: { id: keeper.id, x: keeper.x, y: keeper.y, questId, turnIn: false } };
}
