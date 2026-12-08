import { readRef, type Quest, type QuestObjective } from "@/content";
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

type Objective = QuestObjective;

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
  live(world).filter((keeper) => keeper.services?.quests?.some((q: Quest) => q?.id === questId));

/** Actors that drop `itemKey`, by name. */
function droppersOf(world: ServerWorld, itemKey: string) {
  const names = new Set<string>();
  for (const npc of live(world)) {
    if (npc.drops?.some((drop) => readRef(drop.item).key === itemKey)) names.add(npc.name);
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

/** How many quests it carries at once, as a player takes all a keeper offers. */
const MAX_ACTIVE_QUESTS = 4;

/**
 * What a questing NPC should do next. Like a player it takes every quest the keeper beside it
 * offers, then works on them all together: hunting what any of them needs, keeping what any of
 * them asks for, seeing keepers and bringing each back as it's done.
 */
export function senseQuest(npc: Npc): QuestPlan {
  const active = (npc.quests ?? []).filter((record) => !record.isCompleted);
  if (!active.length) return findQuest(npc);
  const plan = combine(npc, active);
  /* What it has comes first (a talk, a turn-in); then more from a keeper here */
  if (plan.giver || active.length >= MAX_ACTIVE_QUESTS) return plan;
  const more = moreFromKeeperHere(npc);
  return more ? { ...plan, giver: more.giver, headTo: undefined } : plan;
}

/** Every quest's plan in one: all their prey and keeps; the first keeper or room to go to. */
function combine(npc: Npc, active: { questId: string }[]): QuestPlan {
  const plans = active.map((record) => workOn(npc, record.questId));
  /* Bringing one back, or seeing a keeper here, before heading anywhere */
  const visit = plans.find((plan) => plan.giver);
  return {
    prey: [...new Set(plans.flatMap((plan) => plan.prey))],
    keep: [...new Set(plans.flatMap((plan) => plan.keep))],
    giver: visit?.giver,
    /* It finishes what it can here before going after the rest elsewhere */
    headTo: visit || plans.some(isWorkHere) ? undefined : plans.find((plan) => plan.headTo)?.headTo,
    /* With quests to finish it never wanders off on its route: it waits for what it needs */
    settled: true,
  };
}

/** A plan it works on where it is: prey to hunt, with nowhere else to go for it. */
const isWorkHere = (plan: QuestPlan) => plan.prey.length > 0 && !plan.headTo && !plan.giver;

/** A keeper in its room with another quest it can take, to take that too. */
function moreFromKeeperHere(npc: Npc) {
  for (const keeper of live(npc.world)) {
    if (keeper.room.name !== npc.room.name || !npc.canReach(keeper)) continue;
    for (const quest of (keeper.services?.quests ?? []) as (Quest | undefined)[]) {
      if (quest && canTake(npc, quest)) {
        return visit(npc, keeper, { questId: quest.id, intent: "accept" });
      }
    }
  }
  return undefined;
}

/** Its next step on the quest it has. */
function workOn(npc: Npc, questId: string): QuestPlan {
  const { world } = npc;
  const quest = world.quests?.[questId];
  const status = quest && npc.getPlayerQuestStatus(quest);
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

/**
 * The room to hunt these mobs in: its own if any live there, even dead ones waiting to come back,
 * else the nearest room where a live one is.
 */
function roomWith(npc: Npc, names: readonly string[]) {
  const here = Object.values(npc.world.npcs).some(
    (mob) =>
      mob.room?.name === npc.room.name &&
      names.includes(mob.name) &&
      !mob.state.isCheatSpawned &&
      !mob.state.ownerId,
  );
  if (here) return npc.room.name;
  const hops = doorDistances(npc.world.doors, npc.room.name);
  let best: string | undefined;
  for (const mob of live(npc.world)) {
    if (!names.includes(mob.name)) continue;
    const away = hops[mob.room.name];
    if (away === undefined) continue;
    if (best === undefined || away < (hops[best] ?? Infinity)) best = mob.room.name;
  }
  return best;
}

/**
 * No quest: a keeper with one it can take. Its own map's first, so it finishes a zone's quests
 * before leaving; elsewhere, the quest nearest its level, then the nearest keeper. With none
 * anywhere, a map at its level.
 */
function findQuest(npc: Npc): QuestPlan {
  const { world } = npc;
  const here = npc.room.name;
  const level = npc.stats.level;
  const hops = doorDistances(world.doors, here);
  let best: { keeper: Npc; questId: string; rank: number[] } | undefined;
  for (const keeper of live(world)) {
    const away = hops[keeper.room.name];
    if (away === undefined) continue;
    /* One here it has no way round to is no use to it */
    if (keeper.room.name === here && !npc.canReach(keeper)) continue;
    for (const quest of (keeper.services?.quests ?? []) as (Quest | undefined)[]) {
      if (!quest || !canTake(npc, quest)) continue;
      const rank = [
        keeper.room.name === here ? 0 : 1,
        Math.abs((quest.level ?? 1) - level),
        away,
        Math.hypot(keeper.x - npc.x, keeper.y - npc.y),
      ];
      if (!best || isBefore(rank, best.rank)) best = { keeper, questId: quest.id, rank };
    }
  }
  if (best)
    return { ...NOTHING, ...visit(npc, best.keeper, { questId: best.questId, intent: "accept" }) };
  /* Nothing to take anywhere: it levels in a map that suits it */
  const zone = pickZone(npc.stats.level, zoneLevels(world), hops);
  if (!zone || zone === npc.room.name) return { ...NOTHING, settled: !!zone };
  return { ...NOTHING, headTo: zone };
}

/** Whether rank `a` sorts before `b`, comparing each part in turn. */
function isBefore(a: readonly number[], b: readonly number[]) {
  for (const [i, value] of a.entries()) {
    if (value !== b[i]) return value < (b[i] ?? Infinity);
  }
  return false;
}

/** A quest at most a level over its own, not taken before, that it has a way to finish. */
function canTake(npc: Npc, quest: Quest) {
  if (!quest.objectives?.length || npc.getPlayerQuestStatus(quest)) return false;
  if ((quest.level ?? 1) > npc.stats.level + QUEST_LEVEL_REACH) return false;
  return quest.objectives.every((objective) => canDo(npc.world, objective));
}

/** Each map's level, from the wild mobs placed there; rated once, as placements don't change. */
const zoneCache = new WeakMap<ServerWorld, Record<string, number>>();

export function zoneLevels(world: ServerWorld) {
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
