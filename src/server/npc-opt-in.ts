import {
  BEHAVIOR_NEEDS,
  DEFAULT_LOOT_RANGE,
  DEFAULT_TRAVEL_STAY,
  type ActorBehaviors,
} from "@/content";
import { canTakeLoot, isGold, LOOT_GRAB_RANGE } from "@/rules/loot";
import { mayRunErrandWith } from "./party-lead-idle";
import {
  doorsOutOf,
  findDoorSpot,
  nextDoorOnFoot,
  type DoorData,
  type WalkGoal,
} from "@/rules/movement";
import {
  approachLoot,
  behaviorOptions,
  isAvoiding,
  isSenseDue,
  isZoneInReach,
  type LootApproach,
  type NpcSenses,
} from "@/rules/npc-behavior";
import { calculateExpValue, calculateNextMaxExp } from "@/rules/stats";
import type { GameEventBus, Point } from "@/rules/world";
import { getBuffCharacterState, getPublicCharacterState } from "@/network/sync";
import type { ServerWorld } from "./server-world";
import type { Npc } from "./npc";
import { moveNpc } from "./npc-room";
import { grantLevelRewards } from "./level-rewards";
import { senseQuest, zoneLevels, type QuestPlan } from "./npc-quests";
import { expAfterDeath } from "@/rules/combat";
import { huntNearest, sensePull } from "./npc-hunt";
import { isApartFromLead, partyLeadOf } from "./npc-party-members";

/*
 * The opt-in behaviors' server side: what they sense from the world, what they carry, and how
 * growing and travelling are undone. Only NPCs that list one get any of this state: plain mobs
 * never reach past `hasOptIns`.
 */

interface OptInState {
  senses: NpcSenses;
  ticks: number;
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
    /* In a party, only with a keeper by its player while they stand still, as it sells */
    senses.quest =
      giver && !isAvoiding(npc.avoiding, giver.id, npc.world.now()) && mayRunErrandWith(npc, giver)
        ? giver
        : undefined;
  }
  /* Its party gone on through a door: it only heads after them, fighting just what attacks it */
  const lead = partyLeadOf(npc);
  if (lead && isApartFromLead(npc, lead)) {
    if (isSenseDue("travel", tick, offset)) state.senses = { door: senseDoor(npc, state) };
    return;
  }
  /* Drops first: the hunt and the rest wait on them */
  if (isSenseDue("loot", tick, offset)) senses.loot = reachLoot(npc, state, senseLoot(npc, state));
  /* In a party it hunts nothing of its own: it fights its party's fights */
  if (isSenseDue("hunt", tick, offset) && !lead) {
    huntNearest(npc, senses, state.quest?.prey ?? []);
    senses.pull = sensePull(npc);
  }
  if (isSenseDue("trade", tick, offset)) senses.shop = senseShop(npc);
  if (isSenseDue("travel", tick, offset)) senses.door = senseDoor(npc, state);
}

/** How far from the one it follows a drop may lie for it to go and pick it up, px. */
const LEADER_LOOT_RANGE = 160;

/** Drops it remembers giving up on, before it forgets them all. */
const MAX_UNREACHABLE_LOOT = 32;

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
    /* Someone else's drop: leave it until it's anyone's, rather than grabbing in vain */
    if (!canTakeLoot(loot, npc.id, npc.world.now())) continue;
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
  /* Waiting on its party's player, it sells what it carries, full or not */
  const wantsToSell =
    (partyLeadOf(npc) && hasSomethingToSell(npc)) ||
    (sellWhen === "full" ? npc.isInventoryFull() : carried >= sellWhen);
  if (!wantsToSell || carried === 0) return undefined;
  let best: NpcSenses["shop"];
  let bestDistance = Infinity;
  for (const keeper of Object.values(npc.world.npcs)) {
    if (keeper === npc || keeper.room?.name !== npc.room.name) continue;
    if (!keeper.services?.shop || keeper.state.isDead || !npc.canReach(keeper)) continue;
    if (isAvoiding(npc.avoiding, keeper.id, npc.world.now())) continue;
    if (!mayRunErrandWith(npc, keeper)) continue;
    const distance = Math.hypot(keeper.x - npc.x, keeper.y - npc.y);
    if (distance < bestDistance) {
      best = { id: keeper.id, x: keeper.x, y: keeper.y };
      bestDistance = distance;
    }
  }
  return best;
}

/** Carries something its quests don't keep. */
function hasSomethingToSell(npc: Npc) {
  const keep = questKeeps(npc);
  return (npc.inventory ?? []).some(
    (item: { key?: string } | null) => item && !keep.includes(item.key ?? ""),
  );
}

/**
 * The door it takes next on its way to `goal`, on foot: through doors inside a map too, when the
 * way there is walled off (see `nextDoorOnFoot`).
 */
function doorToward(npc: Npc, goal: WalkGoal): DoorData | undefined {
  const { world } = npc;
  const here = npc.room.name;
  const gridOf = (map: string) => world.rooms[map]?.pathfinder.grid;
  const name = nextDoorOnFoot(world.doors, gridOf, { map: here, x: npc.x, y: npc.y }, goal);
  return name ? world.doors[here]?.[name] : undefined;
}

/** Where it walks to use `door`: a spot on it a path reaches (see `findDoorSpot`). */
function doorSpot(npc: Npc, door: DoorData): NpcSenses["door"] {
  const spot = findDoorSpot(npc.room.pathfinder, npc, door, npc.bodySize);
  return spot && { name: door.name, ...spot };
}

/** Once its stay is up: the door out toward the next map on its route. */
function senseDoor(npc: Npc, state: OptInState): NpcSenses["door"] {
  const options = behaviorOptions(npc, "travel");
  if (!options) return undefined;
  const { world } = npc;
  const here = npc.room.name;
  /* In a party it goes where the player it goes with went, and nowhere on its own */
  const lead = partyLeadOf(npc);
  if (lead) {
    if (!lead.roomName || !isApartFromLead(npc, lead)) return undefined;
    const door = doorToward(npc, { map: lead.roomName, point: { x: lead.x, y: lead.y } });
    return door && doorSpot(npc, door);
  }
  /* Its quest sends it somewhere: it goes now, whatever its route or stay */
  const questRoom = state.quest?.headTo;
  if (questRoom && questRoom !== here) {
    const door = doorToward(npc, { map: questRoom });
    if (door) return doorSpot(npc, door);
  }
  /* Its quest's mobs are here, or this map suits its level: it stays to hunt */
  if (state.quest?.prey.length || state.quest?.settled) return undefined;
  if (world.now() - state.arrivedAt < (options.stay ?? DEFAULT_TRAVEL_STAY)) return undefined;
  let doorName: string | undefined;
  if (options.route === "roam") {
    /* Only doors it can walk to: one behind walls it would push at for good */
    const levels = zoneLevels(world);
    const out = doorsOutOf(world.doors, here).filter((name) => {
      const door = world.doors[here]?.[name];
      if (!door || !npc.canReach(door.centerPos)) return false;
      /* Never into a map whose mobs are well over its level */
      return !door.destMap || isZoneInReach(levels[door.destMap], npc.stats.level);
    });
    doorName = out[Math.floor(npc.rng() * out.length)];
  } else {
    const route = options.route as readonly string[];
    const at = route.indexOf(here);
    /* Off its route, it heads back to the start of it */
    const next = route[at < 0 ? 0 : (at + 1) % route.length];
    const door = next ? doorToward(npc, { map: next }) : undefined;
    return door && doorSpot(npc, door);
  }
  const door = doorName ? world.doors[here]?.[doorName] : undefined;
  return door && doorSpot(npc, door);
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
    const before = npc.baseStats.level;
    if (amount > 0 && npc.assignExp(amount)) {
      /* Each level's reward, as a player gets: it picks one in a moment (`isBusyClaimingReward`) */
      grantLevelRewards(npc.world, npc, before, npc.baseStats.level);
      npc.world.events.emit("npcLeveled", { npcId: npc.id, roomName: npc.room.name });
    }
  }
}

/**
 * As it comes back from death: it keeps its levels but loses some exp, and a traveller is back in
 * the room it spawned in. It keeps its bag and what gold it didn't drop, as a player does.
 */
export function resetOnRespawn(npc: Npc) {
  if (!optIns.has(npc)) return;
  npc.stats.exp = expAfterDeath(npc.stats.exp);
  returnToSpawnRoom(npc);
}

/** Puts a traveller back where it spawned, in the room it spawned in. False when it's there. */
export function returnToSpawnRoom(npc: Npc): boolean {
  const state = optIns.get(npc);
  const spawnRoom = state && npc.world.rooms[state.spawnRoom];
  if (!spawnRoom || npc.room.name === spawnRoom.name) return false;
  const from = npc.room.name;
  moveNpc(npc, spawnRoom, npc.startingCoords);
  npc.world.events.emit("characterMovedRoom", {
    characterId: npc.id,
    fromRoom: from,
    toRoom: spawnRoom.name,
    isRespawn: true,
  });
  arrivedInRoom(npc);
  return true;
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
