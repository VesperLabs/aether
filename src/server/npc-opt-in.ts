import {
  BEHAVIOR_NEEDS,
  DEFAULT_HUNT_CROWD,
  DEFAULT_HUNT_RANGE,
  DEFAULT_HUNT_REST,
  DEFAULT_LOOT_RANGE,
  DEFAULT_TRAVEL_STAY,
  type ActorBehaviors,
} from "@/content";
import { isGold, LOOT_GRAB_RANGE } from "@/rules/loot";
import { doorsOutOf, nextDoorToward } from "@/rules/movement";
import {
  approachLoot,
  behaviorOptions,
  isAvoiding,
  isNpcAggressive,
  isSenseDue,
  type LootApproach,
  type NpcSenses,
} from "@/rules/npc-behavior";
import { calculateExpValue, calculateNextMaxExp } from "@/rules/stats";
import type { GameEventBus, Point } from "@/rules/world";
import { getBuffCharacterState, getPublicCharacterState } from "@/network/sync";
import type { ServerWorld } from "./server-world";
import type { Npc } from "./npc";
import { moveNpc } from "./npc-room";
import { senseQuest, type QuestPlan } from "./npc-quests";
import { isAlly } from "./allegiance-adapter";

/*
 * The opt-in behaviors' server side: what they sense from the world, what they carry, and how
 * growing and travelling are undone. Only NPCs that list one get any of this state: plain mobs
 * never reach past `hasOptIns`.
 */

interface OptInState {
  senses: NpcSenses;
  ticks: number;
  /** As it spawned, before it grew. */
  baseStats: Npc["baseStats"];
  spawnRoom: string;
  /** When and where it came into the room it is in. */
  arrivedAt: number;
  arrival: Point;
  /** What its quest has it after (see `npc-quests.ts`). */
  quest?: QuestPlan;
  /** How it is getting on with the drop it is after, and drops it gave up on as out of reach. */
  lootApproach?: LootApproach;
  unreachableLoot?: Set<string>;
}

const optIns = new WeakMap<Npc, OptInState>();

/** Whether it has any opt-in behavior at all. */
function hasOptIns({ behaviors: b }: { behaviors?: ActorBehaviors }) {
  return !!(b?.grow || b?.hunt || b?.loot || b?.trade || b?.travel || b?.quest);
}

/** Refuses a spawn whose behaviors lack one they need (`trade` without `loot`). */
export function checkBehaviorNeeds(name: string, behaviors: ActorBehaviors | undefined) {
  for (const [id, needs] of Object.entries(BEHAVIOR_NEEDS)) {
    if (!behaviors?.[id as keyof ActorBehaviors]) continue;
    const missing = (needs ?? []).filter((need) => !behaviors[need]);
    if (missing.length) throw new Error(`${name}: "${id}" needs ${missing.join(", ")}`);
  }
}

function stateOf(npc: Npc): OptInState {
  let state = optIns.get(npc);
  if (!state) {
    state = {
      senses: {},
      ticks: 0,
      baseStats: { ...npc.baseStats },
      spawnRoom: npc.room.name,
      arrivedAt: npc.world.now(),
      arrival: { x: npc.x, y: npc.y },
    };
    optIns.set(npc, state);
  }
  return state;
}

/** Whether `id`'s senses ran this tick for `npc`, so others can sense on the same beat. */
export function isOptInSenseDue(npc: Npc, id: Parameters<typeof isSenseDue>[0]) {
  const state = optIns.get(npc);
  return !!state && isSenseDue(id, state.ticks - 1, npc.nid ?? 0);
}

/** What it last sensed for its opt-in behaviors, for the brain to read. */
export function getSenses(npc: Npc): NpcSenses | undefined {
  return optIns.get(npc)?.senses;
}

/** The item keys its quest needs: kept, never sold. */
export const questKeeps = (npc: Npc) => optIns.get(npc)?.quest?.keep ?? [];

/**
 * Where it calls home when that isn't its spawn: a hunter's is wherever it is (it roams free), and a
 * traveller away from the room it spawned in calls home wherever it came in. Its leash is off.
 */
export function homeAwayFromSpawn(npc: Npc): Point | undefined {
  /* With a player, home is them (`homeOf`) */
  if (npc.state.ownerId || npc.partyId) return undefined;
  if (npc.behaviors?.hunt) return { x: npc.x, y: npc.y };
  const state = optIns.get(npc);
  return state && state.spawnRoom !== npc.room.name ? state.arrival : undefined;
}

/** Each tick it is awake: runs each opt-in behavior's senses when they are due. */
export function senseOptIns(npc: Npc) {
  if (!hasOptIns(npc)) return;
  const state = stateOf(npc);
  const tick = state.ticks++;
  const offset = npc.nid ?? 0;
  const { senses } = state;
  if (isSenseDue("quest", tick, offset) && npc.behaviors?.quest) {
    state.quest = senseQuest(npc);
    const giver = state.quest.giver;
    senses.quest =
      giver && !isAvoiding(npc.avoiding, giver.id, npc.world.now()) ? giver : undefined;
  }
  /* Drops first: the hunt and the rest wait on them */
  if (isSenseDue("loot", tick, offset)) senses.loot = reachLoot(npc, state, senseLoot(npc, state));
  if (isSenseDue("hunt", tick, offset)) huntNearest(npc);
  if (isSenseDue("trade", tick, offset)) senses.shop = senseShop(npc);
  if (isSenseDue("travel", tick, offset)) senses.door = senseDoor(npc, state);
}

/**
 * With nobody to fight yet: takes on the nearest mob in range that fights, by holding a grudge
 * against it, the way a companion joins its owner's fight. The fight behavior does the rest.
 */
function huntNearest(npc: Npc) {
  const options = behaviorOptions(npc, "hunt");
  if (!options || npc.threatTargetId()) return;
  /* Its fight is over: it may get away again in the next one (others reset on walking home) */
  npc.state.retreatAt = undefined;
  const { senses } = stateOf(npc);
  senses.recovering = isRecovering(npc, options, senses.recovering);
  /* Heals up, picks up what the last fight dropped and sees the quest keeper in its room, before
   * looking for the next */
  if (senses.recovering || senses.loot || senses.quest) return;
  const range = options.range ?? DEFAULT_HUNT_RANGE;
  /* Its quest's mobs first, when any are in reach; else whatever fights */
  const wanted = optIns.get(npc)?.quest?.prey ?? [];
  let prey: Npc | undefined;
  let nearest = range;
  let preyIsWanted = false;
  for (const other of Object.values(npc.world.npcs)) {
    if (other === npc || other.room?.name !== npc.room.name || other.state.isDead) continue;
    /* Mobs that fight: not keepers, critters that never fight, or anyone on its side */
    if (other.talks || !behaviorOptions(other, "fight") || isAlly(npc.world, npc, other)) continue;
    const distance = Math.hypot(other.x - npc.x, other.y - npc.y);
    if (distance > range) continue;
    /* Nothing behind walls it has no way round, nor far above its level unless its quest asks */
    const isWanted = wanted.includes(other.name);
    if (!isWanted && other.stats.level > npc.stats.level + HUNT_LEVEL_REACH) continue;
    if (!npc.canReach(other)) continue;
    if (preyIsWanted && !isWanted) continue;
    if (isCrowded(npc, other, options.maxCrowd ?? DEFAULT_HUNT_CROWD.max)) continue;
    if (distance < nearest || (isWanted && !preyIsWanted)) {
      prey = other;
      nearest = distance;
      preyIsWanted = isWanted;
    }
  }
  if (prey) npc.addThreat(prey.id, HUNT_THREAT);
}

/**
 * Whether more than `max` other hostile mobs that attack on sight stand near `prey`: going after it
 * would pull them all in.
 */
function isCrowded(npc: Npc, prey: Npc, max: number) {
  let crowd = 0;
  for (const other of Object.values(npc.world.npcs)) {
    if (other === prey || other === npc || other.room?.name !== npc.room.name) continue;
    if (other.state.isDead || !isNpcAggressive(other) || isAlly(npc.world, npc, other)) continue;
    if (Math.hypot(other.x - prey.x, other.y - prey.y) > DEFAULT_HUNT_CROWD.range) continue;
    if (++crowd > max) return true;
  }
  return false;
}

/** Out of a fight: hurt below `restBelow`, it rests until back to `restUntil` (shares of max hp). */
function isRecovering(
  npc: Npc,
  options: { restBelow?: number; restUntil?: number },
  wasRecovering: boolean | undefined,
) {
  const share = npc.stats.maxHp ? npc.stats.hp / npc.stats.maxHp : 1;
  const below = options.restBelow ?? DEFAULT_HUNT_REST.below;
  const until = Math.max(below, options.restUntil ?? DEFAULT_HUNT_REST.until);
  return wasRecovering ? share < until : share < below;
}

/** How far from the one it follows a drop may lie for it to go and pick it up, px. */
const LEADER_LOOT_RANGE = 160;

/** Drops it remembers giving up on, before it forgets them all. */
const MAX_UNREACHABLE_LOOT = 32;

/** How many levels over its own a mob may be for a hunter to go after it unasked. */
const HUNT_LEVEL_REACH = 2;

/** Threat a hunter starts with on its prey: enough to act on before it fades. */
const HUNT_THREAT = 5;

/** The nearest drop in its room, within range, that it would take and has room for. */
function senseLoot(npc: Npc, state: OptInState): NpcSenses["loot"] {
  const options = behaviorOptions(npc, "loot");
  if (!options) return undefined;
  const range = options.range ?? DEFAULT_LOOT_RANGE;
  const take = options.take ?? "all";
  const leader = npc.findLeader();
  let best: NpcSenses["loot"];
  let bestDistance = range;
  for (const loot of Object.values(npc.world.loots)) {
    if (loot.roomName !== npc.room.name || loot.expiredSince || !loot.item) continue;
    if (state.unreachableLoot?.has(loot.id) || !npc.canReach(loot)) continue;
    /* Going along with someone: only what lies near them, so it never wanders off for a drop */
    if (leader && Math.hypot(loot.x - leader.x, loot.y - leader.y) > LEADER_LOOT_RANGE) continue;
    const { item } = loot;
    const wanted =
      take === "all" || (take === "gold" ? isGold(item) : take.includes(String(item.type)));
    if (!wanted) continue;
    if (!isGold(item) && npc.isInventoryFull(item) && !npc.findFirstOpenBag(item)) continue;
    const distance = Math.hypot(loot.x - npc.x, loot.y - npc.y);
    if (distance > bestDistance) continue;
    best = { id: loot.id, x: loot.x, y: loot.y };
    bestDistance = distance;
  }
  return best;
}

/**
 * Keeps an eye on its walk to `drop`: stalled against something, it reaches over and grabs from
 * where it stands, as a player can; too far to reach, it gives that drop up for another.
 */
function reachLoot(npc: Npc, state: OptInState, drop: NpcSenses["loot"]): NpcSenses["loot"] {
  /* Only a walk to it counts: fighting or resting first isn't being stuck */
  if (!drop || npc.state.behavior !== "loot") {
    state.lootApproach = undefined;
    return drop;
  }
  const distance = Math.hypot(drop.x - npc.x, drop.y - npc.y);
  const { approach, stuck } = approachLoot(state.lootApproach, drop.id, distance, npc.world.now());
  state.lootApproach = approach;
  if (!stuck) return drop;
  if (distance <= LOOT_GRAB_RANGE) return { ...drop, reach: true };
  /* Drops expire, so an old list only grows: start it over now and then */
  if ((state.unreachableLoot?.size ?? 0) > MAX_UNREACHABLE_LOOT) state.unreachableLoot = undefined;
  (state.unreachableLoot ??= new Set()).add(drop.id);
  state.lootApproach = undefined;
  return senseLoot(npc, state);
}

/** Once it carries enough to sell: the nearest shopkeeper in its room. */
function senseShop(npc: Npc): NpcSenses["shop"] {
  const options = behaviorOptions(npc, "trade");
  if (!options) return undefined;
  const carried = (npc.inventory ?? []).filter(Boolean).length;
  const sellWhen = options.sellWhen ?? "full";
  const wantsToSell = sellWhen === "full" ? npc.isInventoryFull() : carried >= sellWhen;
  if (!wantsToSell || carried === 0) return undefined;
  let best: NpcSenses["shop"];
  let bestDistance = Infinity;
  for (const keeper of Object.values(npc.world.npcs)) {
    if (keeper === npc || keeper.room?.name !== npc.room.name) continue;
    if (!keeper.services?.shop || keeper.state.isDead || !npc.canReach(keeper)) continue;
    if (isAvoiding(npc.avoiding, keeper.id, npc.world.now())) continue;
    const distance = Math.hypot(keeper.x - npc.x, keeper.y - npc.y);
    if (distance < bestDistance) {
      best = { id: keeper.id, x: keeper.x, y: keeper.y };
      bestDistance = distance;
    }
  }
  return best;
}

/** Once its stay is up: the door out toward the next map on its route. */
function senseDoor(npc: Npc, state: OptInState): NpcSenses["door"] {
  const options = behaviorOptions(npc, "travel");
  if (!options) return undefined;
  const { world } = npc;
  const here = npc.room.name;
  /* Its quest sends it somewhere: it goes now, whatever its route or stay */
  const questRoom = state.quest?.headTo;
  if (questRoom && questRoom !== here) {
    const door = world.doors[here]?.[nextDoorToward(world.doors, here, questRoom) ?? ""];
    if (door) return { name: door.name, ...door.centerPos };
  }
  /* Its quest's mobs are here, or this map suits its level: it stays to hunt */
  if (state.quest?.prey.length || state.quest?.settled) return undefined;
  if (world.now() - state.arrivedAt < (options.stay ?? DEFAULT_TRAVEL_STAY)) return undefined;
  let doorName: string | undefined;
  if (options.route === "roam") {
    const out = doorsOutOf(world.doors, here);
    doorName = out[Math.floor(npc.rng() * out.length)];
  } else {
    const route = options.route as readonly string[];
    const at = route.indexOf(here);
    /* Off its route, it heads back to the start of it */
    const next = route[at < 0 ? 0 : (at + 1) % route.length];
    doorName = next ? nextDoorToward(world.doors, here, next) : undefined;
  }
  const door = doorName ? world.doors[here]?.[doorName] : undefined;
  return door && { name: door.name, ...door.centerPos };
}

/** It came into a new room: its stay starts over and it forgets what it sensed in the last. */
export function arrivedInRoom(npc: Npc) {
  const state = optIns.get(npc);
  if (!state) return;
  state.arrivedAt = npc.world.now();
  state.arrival = { x: npc.x, y: npc.y };
  state.senses = {};
}

/** A growing NPC gains exp for each foe its hits killed, as a player would, up to its cap. */
export function growFromKills(npc: Npc, hits: readonly Hit[]) {
  const grow = behaviorOptions(npc, "grow");
  if (!grow) return;
  for (const hit of hits) {
    if (hit.type !== "death" || hit.to === npc.id) continue;
    const victim = npc.world.players[hit.to] ?? npc.world.npcs[hit.to];
    if (!victim || (grow.maxLevel && npc.baseStats.level >= grow.maxLevel)) continue;
    stateOf(npc);
    const amount = calculateExpValue({
      playerLevel: npc.stats.level,
      mobLevel: victim.stats.level,
    });
    npc.baseStats.maxExp ||= calculateNextMaxExp(npc.baseStats.level);
    if (amount > 0 && npc.assignExp(amount)) {
      npc.world.events.emit("npcLeveled", { npcId: npc.id, roomName: npc.room.name });
    }
  }
}

/**
 * As it comes back from death: what it grew is lost (growth isn't saved) and a traveller is back
 * in the room it spawned in. It keeps its bag and what gold it didn't drop, as a player does.
 */
export function resetOnRespawn(npc: Npc) {
  const state = optIns.get(npc);
  if (!state) return;
  npc.baseStats = { ...state.baseStats };
  npc.stats.exp = 0;
  const spawnRoom = npc.world.rooms[state.spawnRoom];
  if (spawnRoom && npc.room.name !== spawnRoom.name) {
    const from = npc.room.name;
    moveNpc(npc, spawnRoom, npc.startingCoords);
    npc.world.events.emit("characterMovedRoom", {
      characterId: npc.id,
      fromRoom: from,
      toRoom: spawnRoom.name,
      isRespawn: true,
    });
  }
  arrivedInRoom(npc);
}

/** A growing NPC levelled, or one put on new gear: its room sees its new level, stats and look. */
export function subscribeGrowthMessages(bus: GameEventBus, world: ServerWorld) {
  const offs = [
    bus.on("npcLeveled", ({ npcId, roomName }) => {
      const npc = world.npcs[npcId];
      if (!npc) return;
      const npcs = [getBuffCharacterState(npc)];
      world.io.to(roomName).emit("buffUpdate", { npcs, npcIdsThatLeveled: [npc.id] });
    }),
    bus.on("npcGearChanged", ({ npcId, roomName }) => {
      const npc = world.npcs[npcId];
      if (npc) world.io.to(roomName).emit("playerUpdate", getPublicCharacterState(npc));
    }),
  ];
  return () => offs.forEach((off) => off());
}
