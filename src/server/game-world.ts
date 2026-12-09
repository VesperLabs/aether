import { CHAR_CLASSES } from "@/content";
import { startingKit } from "./auth/character-defaults";
import { findCharacter } from "./find-character";
import { rollAppearance, rollName } from "@/rules/character";
import type { ServerWorld } from "./server-world";
import { ItemBuilder, QuestBuilder, actors, isActorId, mapList, type Dice } from "@/content";
import { createServerDice } from "./server-dice";
import { readMapFile } from "./map-files";
import { isInWater, nearestWater } from "@/rules/movement";
import { subscribeLoot, type LootItem } from "@/rules/loot";
import { mergeBehaviors, subscribeThreat } from "@/rules/npc-behavior";
import { subscribeQuests } from "@/rules/quests";
import { npcBaseStats, subscribeStats, withExpGain } from "@/rules/stats";
import { addRoom, createRoom, createWorld } from "@/rules/world";
import { createTickHealth } from "./tick-health";
import { spawnLoot } from "./loot-adapter";
import { subscribeNpcMessages } from "./npc-messages";
import { subscribeCombatMessages } from "./combat-messages";
import { subscribeNpcRolls } from "./npc-roll";
import { subscribeLootMessages } from "./loot-messages";
import { subscribePlayerSaves } from "./player-saves";
import { subscribeShopMessages } from "./shop-stock";
import { subscribeRoomMessages } from "./room-messages";
import { subscribeGrowthMessages } from "./npc-opt-in";
import { subscribeKnockbackMessages, subscribePoseForgetting } from "./net/handlers/movement";
import { subscribeDebugMessages } from "./debug-messages";
import { subscribeFuseBombMessages } from "./fuse-bomb-messages";
import { Npc } from "./npc";
import { growActivePet } from "./pet-growth";
import type { NpcDefinition } from "./npc-build";
import { subscribeOwnedNpcs, threatOfHit } from "./owned-npcs";
import { DEFAULT_SERVER_FPS, createNetIds, type GameIo } from "@/network";
import type { Database } from "./persistence/database";

/** An actor's content, ready to place. Flavour text is for the wiki; spawned actors don't carry it. */
function getActorDefinition(name: string): NpcDefinition | undefined {
  if (!isActorId(name)) return;
  const { flavor: _flavor, ...actor } = actors[name];
  return actor as NpcDefinition;
}

/** Puts every NPC the map places into the world. */
function spawnNpcs(world: ServerWorld, room: Room) {
  for (const placed of room.map.objects.Npcs ?? []) {
    if (!spawnNpc(world, room, placed)) {
      console.log(`❌ Map npc "${placed.name}" is broken or not found in ${room.name}`);
    }
  }
}

/** Puts one actor into a room. Returns undefined when no actor has that name. */
export function spawnNpc(
  world: ServerWorld,
  room: Room,
  {
    name,
    x,
    y,
    properties = [],
    equipment,
    level,
  }: {
    name: string;
    x: number;
    y: number;
    properties?: { name: string; value: unknown }[];
    /** Gear worn over the actor's own, by slot (`handRight: "axe"`). */
    equipment?: Record<string, string>;
    /** Its level, over its actor's: a pet that has grown. */
    level?: number;
  },
): Npc | undefined {
  const npc = getActorDefinition(name);
  if (!npc) return;
  /* A swimmer placed on the bank lives in the water beside it; with none nearby it walks */
  if (npc.habitat === "water" && !isInWater(room.map.grid, x, y)) {
    const water = nearestWater(room.map.grid, { x, y });
    if (water) ({ x, y } = water);
    else npc.habitat = undefined;
  }
  const id = world.dice.newId();
  const spawn = Object.fromEntries(properties.map((p) => [p.name, p.value]));
  /* A spawn's `walkRange` is its `wander` radius there, and its `tint` colors it over the actor's */
  const { walkRange, tint, ...state } = spawn;
  const { tints, randomLook, randomName, ...actorProfile } = npc.profile;
  const look = randomLook ? { ...actorProfile, ...rollAppearance(world.rng) } : actorProfile;
  const profile = randomName ? { ...look, userName: rollName(look.gender, world.rng) } : look;
  const rolled = tints?.length ? tints[Math.floor(world.rng() * tints.length)] : undefined;
  const chosenTint = typeof tint === "string" ? tint : rolled;
  /* A random class starts with its weapon, spell and dodge (on Shift), as a new player of it does */
  const charClass = npc.randomClass
    ? CHAR_CLASSES[Math.floor(world.rng() * CHAR_CLASSES.length)]
    : npc.charClass;
  const kit = npc.randomClass ? startingKit(charClass) : undefined;
  world.npcs[id] = new Npc(world, {
    id,
    room,
    ...npc,
    charClass,
    ...(kit && { abilities: { ...npc.abilities, 1: kit.spell, 7: kit.dodge } }),
    profile: chosenTint ? { ...profile, tint: chosenTint } : profile,
    equipment: { ...npc.equipment, ...(kit && { handRight: kit.weapon }), ...equipment },
    behaviors: mergeBehaviors(
      npc.behaviors,
      typeof walkRange === "number" ? { wander: { radius: walkRange } } : {},
    ),
    //need to merge these keys together, but add their values
    baseStats: npcBaseStats({
      ...npc,
      charClass,
      ...(level && { baseStats: { ...npc.baseStats, level } }),
    }),
    name,
    kind: "npc",
    x,
    y,
    state: {
      ...npc.state,
      ...state,
    },
    startingCoords: { x: npc?.x, y: npc?.y },
  }) as unknown as Npc;
  world.npcs[id].nid = world.netIds.take(id);
  /* Resting from the start, so a room sent before its first tick (a pet out as its owner
   * logs in) shows it resting, not a buff update the client may not be ready for */
  world.npcs[id].checkIsResting();
  return world.npcs[id];
}

/** The game world with every map loaded, its NPCs spawned and the event subscribers wired up. */
export function createServerWorld({
  io,
  db,
  now,
  dice = createServerDice(),
  mapNpcs = true,
}: {
  io: GameIo;
  db: Database;
  now: () => number;
  /** Every roll and id in the world; pass seeded dice to replay a run exactly. */
  dice?: Dice;
  /** Whether to spawn the NPCs the maps place. Simulations turn this off for a controlled world. */
  mapNpcs?: boolean;
}): ServerWorld {
  const world = createWorld(QuestBuilder.buildAllQuests(dice)) as ServerWorld;
  world.io = io;
  world.db = db;
  world.now = now;
  world.netIds = createNetIds();
  world.observers = new Set();
  world.dice = dice;
  world.rng = dice.random;
  world.tickHealth = createTickHealth(1000 / DEFAULT_SERVER_FPS);

  for (const asset of mapList) {
    addRoom(world, createRoom(asset.name, readMapFile(asset.json), now()));
  }
  if (mapNpcs) for (const room of Object.values(world.rooms)) spawnNpcs(world, room);

  subscribeNpcMessages(world.events, io);
  subscribeCombatMessages(world.events, io);
  subscribeNpcRolls(world.events, world);
  subscribeLootMessages(world.events, world);
  subscribePlayerSaves(world.events, world);
  subscribeShopMessages(world.events, world);
  subscribeRoomMessages(world.events, world);
  subscribeGrowthMessages(world.events, world);
  subscribeKnockbackMessages(world.events, world);
  subscribePoseForgetting(world.events, world);
  subscribeDebugMessages(world.events, io);
  subscribeFuseBombMessages(world.events, io);
  subscribeThreat(world.events, (victimId, attackerId, amount) => {
    world.npcs[victimId]?.addThreat(attackerId, threatOfHit(world, attackerId, amount));
  });
  subscribeOwnedNpcs(world.events, world);
  subscribeStats(world.events, (characterId, amount, kill) => {
    const player = world.players[characterId];
    if (!player) return;
    player.assignExp(withExpGain(amount, player.stats.expGain));
    /* Its pet out with it grows too, by what the kill is worth at the pet's own level */
    growActivePet(world, player, kill);
  });
  subscribeQuests(world.events, (characterId, mobName) => {
    findCharacter(world, characterId)?.addNpcKill(mobName);
  });
  subscribeLoot(world.events, {
    rng: world.rng,
    rollWorldDrop: (mobLevel, magicFind, killerId) =>
      ItemBuilder.rollDrop(dice, mobLevel, magicFind, findCharacter(world, killerId)?.charClass),
    buildItem: (ref) => ItemBuilder.buildItem(dice, ref) as LootItem | null,
    getMobDropInfo: (mobId) => {
      const npc = world.npcs[mobId];
      return (
        npc && {
          /* Like a player, it drops only the gold it carries (on death), never a loot roll */
          drops: npc.playerLike ? undefined : npc.drops,
          noWorldDrops: npc.playerLike || npc.state?.noWorldDrops,
          isOwned: !!npc.state?.ownerId,
          /* Anything that fights carries gold; keepers and dummies that never fight don't */
          dropsGold: !npc.playerLike && npc.behaviors?.fight !== false,
        }
      );
    },
    spawnLoot: (roomName, spawn) => spawnLoot(world, roomName, spawn),
  });
  return world;
}
