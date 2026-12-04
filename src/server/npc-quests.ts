import { readRef } from "@/content";
import { doorDistances } from "@/rules/movement";
import { pickZone, zoneLevel, type NpcSenses } from "@/rules/npc-behavior";
import type { Npc } from "./npc";
import type { ServerWorld } from "./server-world";

/*
 * The `quest` behavior's eyes: which quest an NPC takes, what each objective needs of it, and
 * where to go to turn it in. Every kind a player gets: kill (`bounty`) quests are hunted, talk
 * (`chat`) quests walked to, and item quests gathered from the mobs that drop the item or bought
 * from a keeper who sells it. It only takes a quest it has a way to finish.
 */

type Objective = {
  type: string;
  monster?: string;
  keeper?: string;
  item?: string;
  amount?: number;
};
type QuestData = { id: string; level?: number; objectives?: Objective[] };

/** What it is after on its quest, as of this sensing. */
export interface QuestPlan {
  /** A keeper in its room to deal with: take or turn in a quest, talk, or buy from. */
  giver?: NpcSenses["quest"];
  /** The mobs its quest needs killed, or that drop what it needs: its hunt goes after these first. */
  prey: string[];
  /** The item keys its quest needs: it keeps them rather than sell them. */
  keep: string[];
  /**
   * A room to head for: where its prey lives, where a keeper it needs is, where a quest it can take
   * is offered, or else a map at its level.
   */
  headTo?: string;
  /** It's in a map at its level with nothing to take: it stays and hunts, rather than roam off. */
  settled?: boolean;
}

const NOTHING: QuestPlan = { prey: [], keep: [] };

/** How far over its level a quest it takes may be. */
const QUEST_LEVEL_REACH = 1;

const live = (world: ServerWorld) =>
  Object.values(world.npcs).filter((npc) => !npc.state.isDead && !npc.state.isAway);

/** The keepers anywhere who hand out `questId`. */
const giversOf = (world: ServerWorld, questId: string) =>
  live(world).filter((keeper) =>
    keeper.services?.quests?.some((q: QuestData) => q?.id === questId),
  );

/** Actors that drop `itemKey`, by name. */
function droppersOf(world: ServerWorld, itemKey: string) {
  const names = new Set<string>();
  for (const npc of live(world)) {
    if (npc.drops?.some((drop) => readRef(drop.item as never).key === itemKey)) names.add(npc.name);
  }
  return [...names];
}

/** Keepers selling `itemKey`, with the shelf it's on. */
function sellersOf(world: ServerWorld, itemKey: string) {
  return live(world).flatMap((keeper) => {
    const slot = (keeper.services?.shop ?? []).findIndex(
      (s: { item?: { key?: string } | null } | null) => s?.item?.key === itemKey,
    );
    return slot >= 0 ? [{ keeper, slot }] : [];
  });
}

/** A live actor called `name`: a mob to hunt or a keeper to see. */
const findActor = (world: ServerWorld, name: string) => live(world).find((n) => n.name === name);

/** Whether each objective has a way to be done: a mob to hunt, a keeper to see, an item source. */
function canDo(world: ServerWorld, objective: Objective) {
  if (objective.type === "bounty")
    return !!objective.monster && !!findActor(world, objective.monster);
  if (objective.type === "chat") return !!objective.keeper && !!findActor(world, objective.keeper);
  if (objective.type === "item" && objective.item) {
    return (
      droppersOf(world, objective.item).length > 0 || sellersOf(world, objective.item).length > 0
    );
  }
  return false;
}

/** A keeper as a place to go: here, it walks up; elsewhere, it heads for their room. */
function visit(
  npc: Npc,
  keeper: Npc,
  sense: Omit<NonNullable<NpcSenses["quest"]>, "id" | "x" | "y">,
) {
  if (keeper.room.name !== npc.room.name) return { headTo: keeper.room.name };
  return { giver: { id: keeper.id, x: keeper.x, y: keeper.y, ...sense } };
}

/** What a questing NPC should do next: take a quest, work on it, or bring it back. */
export function senseQuest(npc: Npc): QuestPlan {
  const active = (npc.quests ?? []).find((record) => !record.isCompleted);
  if (active) return workOn(npc, active.questId);
  return findQuest(npc);
}

/** Its next step on the quest it has. */
function workOn(npc: Npc, questId: string): QuestPlan {
  const { world } = npc;
  const quest = world.quests?.[questId] as QuestData | undefined;
  const status = quest && npc.getPlayerQuestStatus(quest as never);
  if (!quest || !status) return NOTHING;
  const objectives = quest.objectives ?? [];
  const keep = objectives.flatMap((o) => (o.type === "item" && o.item ? [o.item] : []));
  if (status.isReady) {
    const giver = giversOf(world, quest.id)[0];
    return giver
      ? { prey: [], keep, ...visit(npc, giver, { questId, intent: "turnIn" }) }
      : NOTHING;
  }
  const prey: string[] = [];
  for (const [i, objective] of objectives.entries()) {
    if (status.objectives?.[i]?.isReady) continue;
    if (objective.type === "bounty" && objective.monster) prey.push(objective.monster);
    if (objective.type === "chat" && objective.keeper) {
      const keeper = findActor(world, objective.keeper);
      if (keeper) return { prey, keep, ...visit(npc, keeper, { questId, intent: "talk" }) };
    }
    if (objective.type === "item" && objective.item) {
      const droppers = droppersOf(world, objective.item);
      if (droppers.length) {
        prey.push(...droppers);
        continue;
      }
      const seller = sellersOf(world, objective.item)[0];
      if (seller) {
        const have = status.objectives?.[i]?.numCollected ?? 0;
        const buy = {
          questId,
          intent: "buy" as const,
          slot: seller.slot,
          amount: (objective.amount ?? 1) - have,
        };
        return { prey, keep, ...visit(npc, seller.keeper, buy) };
      }
    }
  }
  const room = roomWith(npc, prey);
  return { prey, keep, headTo: room !== npc.room.name ? room : undefined };
}

/** A room where a live one of these mobs is, its own first. */
function roomWith(npc: Npc, names: readonly string[]) {
  const rooms = new Set(
    live(npc.world)
      .filter((o) => names.includes(o.name))
      .map((o) => o.room.name),
  );
  return rooms.has(npc.room.name) ? npc.room.name : [...rooms][0];
}

/** No quest: the nearest keeper with one it can take, this map first, else a map at its level. */
function findQuest(npc: Npc): QuestPlan {
  const { world } = npc;
  const hops = doorDistances(world.doors, npc.room.name);
  let best: { keeper: Npc; questId: string; hops: number; distance: number } | undefined;
  for (const keeper of live(world)) {
    const away = hops[keeper.room.name];
    if (away === undefined) continue;
    for (const quest of (keeper.services?.quests ?? []) as (QuestData | undefined)[]) {
      if (!quest || !canTake(npc, quest)) continue;
      const distance = Math.hypot(keeper.x - npc.x, keeper.y - npc.y);
      if (!best || away < best.hops || (away === best.hops && distance < best.distance)) {
        best = { keeper, questId: quest.id, hops: away, distance };
      }
    }
  }
  if (best)
    return { ...NOTHING, ...visit(npc, best.keeper, { questId: best.questId, intent: "accept" }) };
  /* Nothing to take anywhere: it levels in a map that suits it */
  const zone = pickZone(npc.stats.level, zoneLevels(world), hops);
  if (!zone || zone === npc.room.name) return { ...NOTHING, settled: !!zone };
  return { ...NOTHING, headTo: zone };
}

/** A quest at most a level over its own, not taken before, that it has a way to finish. */
function canTake(npc: Npc, quest: QuestData) {
  if (!quest.objectives?.length || npc.getPlayerQuestStatus(quest as never)) return false;
  if ((quest.level ?? 1) > npc.stats.level + QUEST_LEVEL_REACH) return false;
  return quest.objectives.every((objective) => canDo(npc.world, objective));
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
