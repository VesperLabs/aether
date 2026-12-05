// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it, onTestFinished } from "vitest";
import { ItemBuilder } from "@/content";
import { nextDoorToward } from "@/rules/movement";
import { acceptQuest, moveCharacterToRoom } from "../actions";
import { spawnLoot } from "../loot-adapter";
import { checkBehaviorNeeds, growFromKills } from "../npc-opt-in";
import { equipUpgrades } from "../npc-equip";
import { isAlly } from "../allegiance-adapter";
import { senseQuest } from "../npc-quests";
import { performNpcAction } from "../npc-intents";
import { createServerDice } from "../server-dice";
import { once, startTestServer, TEST_SEED, type TestServer } from "./test-server";

/** NPCs that opt into looting, trading, travelling and growing, in a real world. */
let server: TestServer;

type Anything = any;

const dice = createServerDice(TEST_SEED + 4);

beforeAll(async () => {
  server = await startTestServer();
}, 60000);

afterAll(() => server?.close());

/** A peaceful NPC in `roomName` (the player's, by default) with these behaviors, the player watching from afar. */
async function optedIn(behaviors: Record<string, unknown>, roomName?: string) {
  const { socket, world, player } = await server.login("warrior");
  const room = roomName ?? player.roomName;
  if (room !== player.roomName) moveCharacterToRoom(player, room, { x: player.x, y: player.y });
  /* A mob that walks about all day: not a keeper, a pet, or a critter that goes away at times */
  const candidates = Object.values<Anything>(world.npcs).filter(
    (n) => n.room?.name === room && !n.state.isDead && !n.talks && !n.state.ownerId,
  );
  const npc = candidates.find((n) => n.aggressive) ?? candidates[0];
  npc.behaviors = { fight: false, wander: false, ...behaviors };
  player.stats.hp = player.stats.maxHp = 100000;
  return { socket, world, player, npc };
}

describe("opt-in behaviors", () => {
  it("a looter walks to a drop and picks it up", async () => {
    const { socket, world, npc } = await optedIn({ loot: {} });
    const item = ItemBuilder.buildItem(dice, "linenRobe");
    spawnLoot(world, npc.room.name, { x: npc.x + 40, y: npc.y, item });
    await server.until(socket, () => npc.inventory.some((i: Anything) => i?.id === item?.id), {
      maxMs: 20000,
    });
    expect(Object.values<Anything>(world.loots).some((l) => l.item?.id === item?.id)).toBe(false);
  });

  it("a trader sells what it carries to a shopkeeper in its room", async () => {
    const keeper = Object.values<Anything>(server.world.npcs).find((n) => n.services?.shop);
    const { socket, npc } = await optedIn({ loot: {}, trade: { sellWhen: 1 } }, keeper.room.name);
    npc.inventory = [ItemBuilder.buildItem(dice, "linenRobe")];
    npc.gold = 0;
    await server.until(socket, () => npc.gold > 0, { maxMs: 30000 });
    expect(npc.inventory.filter(Boolean)).toHaveLength(0);
  });

  it("a traveller walks through a door to the next map on its route", async () => {
    const { socket, world, npc } = await optedIn({});
    const here = npc.room.name;
    const doorName = Object.keys(world.doors[here]).find((name) => {
      const dest = world.doors[here][name].destMap;
      return dest && world.rooms[dest] && nextDoorToward(world.doors, here, dest) === name;
    });
    const next = world.doors[here][doorName as string].destMap;
    /* Put it by the door so the walk is short */
    const door = world.doors[here][doorName as string];
    Object.assign(npc, { x: door.centerPos.x + 30, y: door.centerPos.y });
    npc.behaviors = { ...npc.behaviors, travel: { route: [here, next], stay: 0 } };
    await server.until(socket, () => npc.room.name === next, { maxMs: 20000 });
    expect(npc.roomName).toBe(next);
  });

  it("a growing NPC levels from its kills, and goes back to its level when it respawns", async () => {
    const { npc, player } = await optedIn({ grow: {} });
    const level = npc.baseStats.level;
    player.stats.level = level + 5;
    for (let i = 0; i < 20; i++)
      growFromKills(npc, [{ type: "death", from: npc.id, to: player.id }]);
    expect(npc.baseStats.level).toBeGreaterThan(level);
    npc.setDead();
    npc.state.deadTime = -Infinity;
    npc.tryRespawn();
    expect(npc.baseStats.level).toBe(level);
  });

  it("a hunter goes after a mob on sight, and the mob fights back", async () => {
    const { socket, world, npc } = await optedIn({ hunt: {}, fight: {} });
    const prey = Object.values<Anything>(world.npcs).find(
      (n) =>
        n !== npc &&
        n.room?.name === npc.room.name &&
        !n.state.isDead &&
        !n.talks &&
        n.behaviors?.fight !== false,
    );
    Object.assign(prey, { x: npc.x + 40, y: npc.y });
    /* Every other mob keeps out of it: ones that attack on sight would join in */
    const others = Object.values<Anything>(world.npcs).filter(
      (other) => other !== npc && other !== prey && !other.talks,
    );
    const kept = others.map((other) => other.behaviors);
    for (const other of others) other.behaviors = { fight: false };
    onTestFinished(() => others.forEach((other, i) => (other.behaviors = kept[i])));
    prey.stats.hp = prey.stats.maxHp = 100000;
    npc.stats.hp = npc.stats.maxHp = 100000;
    await server.until(socket, () => prey.stats.hp < 100000, { maxMs: 20000 });
    expect(npc.threatTargetId()).toBe(prey.id);
    await server.until(socket, () => prey.threatTargetId() === npc.id, { maxMs: 5000 });
  });

  it("a hunter's kill drops loot like a player's, and it doesn't walk home after", async () => {
    const { socket, world, npc } = await optedIn({ hunt: {}, fight: {} });
    const prey = Object.values<Anything>(world.npcs).find(
      (n) =>
        n !== npc &&
        n.room?.name === npc.room.name &&
        !n.state.isDead &&
        !n.talks &&
        n.behaviors?.fight !== false,
    );
    Object.assign(prey, { x: npc.x + 30, y: npc.y });
    Object.assign(prey.stats, { hp: 1, dodgeChance: 0, blockChance: 0 });
    npc.stats.hp = npc.stats.maxHp = 100000;
    const kills: Anything[] = [];
    world.events.on("mobKilled", (kill: Anything) => kill.mobId === prey.id && kills.push(kill));
    await server.until(socket, () => prey.state.isDead, { maxMs: 20000 });
    expect(kills).toEqual([expect.objectContaining({ killerId: npc.id })]);
    await server.run(socket, 500);
    expect(npc.state.isResetting).toBeFalsy();
  });

  it("a hurt hunter rests until it has healed before it hunts again", async () => {
    const { socket, world, npc } = await optedIn({ hunt: { restBelow: 0.5, restUntil: 0.9 } });
    const prey = Object.values<Anything>(world.npcs).find(
      (n) =>
        n !== npc &&
        n.room?.name === npc.room.name &&
        !n.state.isDead &&
        !n.talks &&
        n.behaviors?.fight !== false,
    );
    Object.assign(prey, { x: npc.x + 40, y: npc.y });
    npc.stats.hp = Math.floor(npc.stats.maxHp * 0.3);
    await server.run(socket, 1000);
    expect(npc.state.behavior).toBe("recover");
    expect(npc.threatTargetId()).toBeFalsy();
    /* Healed past `restUntil`: back to the hunt, after whichever mob is nearest */
    npc.stats.hp = npc.stats.maxHp;
    Object.assign(prey, { x: npc.x + 40, y: npc.y });
    await server.until(socket, () => !!npc.threatTargetId(), { maxMs: 5000 });
  });

  it("an NPC that equips puts on stronger gear it carries, and keeps what's better on", async () => {
    const { npc } = await optedIn({ loot: {}, equip: {} });
    npc.equipment.armor = ItemBuilder.buildItem(dice, "linenRobe");
    Object.assign(npc.stats, { dexterity: 999, strength: 999, intelligence: 999 });
    npc.inventory = [ItemBuilder.buildItem(dice, "leatherCoat")];
    equipUpgrades(npc);
    expect(npc.equipment.armor.key).toBe("leatherCoat");
    expect(npc.inventory.some((i: Anything) => i?.key === "linenRobe")).toBe(true);
    /* The robe it took off is worse: it stays in the bag */
    equipUpgrades(npc);
    expect(npc.equipment.armor.key).toBe("leatherCoat");
  });

  it("an NPC that equips puts plate over a robe of the same tier and worth", async () => {
    const { npc } = await optedIn({ loot: {}, equip: {} });
    npc.equipment.armor = ItemBuilder.buildItem(dice, "linenRobe");
    Object.assign(npc.stats, { strength: 999 });
    npc.inventory = [ItemBuilder.buildItem(dice, "copperPlate")];
    equipUpgrades(npc);
    expect(npc.equipment.armor.key).toBe("copperPlate");
  });

  it("an NPC that equips sockets the cards it carries into what it holds", async () => {
    const { npc } = await optedIn({ loot: {}, equip: {} });
    npc.equipment.handRight = ItemBuilder.buildItem(dice, { key: "sword", slots: 2 });
    npc.inventory = [ItemBuilder.buildItem(dice, "hornetCard", 3)];
    equipUpgrades(npc);
    expect(npc.equipment.handRight.mods).toEqual(["sharp", "sharp"]);
    expect(npc.inventory[0]?.amount).toBe(1);
  });

  it("an NPC that equips fills a bare slot, empty hands too", async () => {
    const { npc } = await optedIn({ loot: {}, equip: {} });
    delete npc.equipment.boots;
    npc.equipment.handRight = null;
    npc.inventory = [
      ItemBuilder.buildItem(dice, "rawhideBoots"),
      ItemBuilder.buildItem(dice, "sword"),
    ];
    Object.assign(npc.stats, { dexterity: 999, strength: 999 });
    equipUpgrades(npc);
    expect(npc.equipment.boots?.key).toBe("rawhideBoots");
    expect(npc.equipment.handRight?.key).toBe("sword");
  });

  it("anyone who dies drops a tenth of their gold where they fell", async () => {
    const { world, player, npc } = await optedIn({});
    player.gold = 100;
    player.setDead();
    expect(player.gold).toBe(90);
    npc.gold = 50;
    npc.setDead();
    expect(npc.gold).toBe(45);
    const piles = Object.values<Anything>(world.loots).filter((l) => l.item?.type === "gold");
    expect(piles.map((l) => l.item.amount)).toEqual(expect.arrayContaining([10, 5]));
  });

  it("a quester takes a kill quest from a keeper, and turns it in once its kills are done", async () => {
    const isBounty = (q: Anything) =>
      q?.objectives?.length && q.objectives.every((o: Anything) => o.type === "bounty");
    const keeper = Object.values<Anything>(server.world.npcs).find((n) =>
      n.services?.quests?.some(isBounty),
    );
    /* Its hunt reaches nowhere, so the keeper's mobs don't keep it busy */
    const { socket, npc } = await optedIn({ hunt: { range: 1 }, quest: {} }, keeper.room.name);
    npc.baseStats.level = 99;
    npc.calculateStats();
    Object.assign(npc, { x: keeper.x + 30, y: keeper.y });
    await server.until(socket, () => npc.quests.length > 0, { maxMs: 30000 });
    const quest = server.world.quests[npc.quests[0].questId];
    expect(isBounty(quest)).toBe(true);
    const goldBefore = npc.gold;
    for (const { monster, amount } of quest.objectives) {
      for (let i = 0; i < amount; i++) npc.addNpcKill(monster);
    }
    Object.assign(npc, { x: keeper.x + 30, y: keeper.y });
    await server.until(socket, () => npc.quests[0].isCompleted, { maxMs: 30000 });
    expect(npc.gold).toBeGreaterThanOrEqual(goldBefore);
  });

  it("a quester with nothing to take heads for a map that suits its level", async () => {
    const { npc } = await optedIn({ hunt: { range: 1 }, quest: {} }, "wildwood");
    /* Every quest done already, so only the zones are left to choose from */
    npc.quests = Object.keys(server.world.quests).map((questId) => ({
      questId,
      isCompleted: true,
    }));
    const at = (level: number) => {
      npc.baseStats.level = level;
      npc.calculateStats();
      return senseQuest(npc);
    };
    /* The wildwood's mobs are level 1: a newcomer stays; at 10 it heads for the foothills */
    expect(at(1)).toMatchObject({ settled: true });
    expect(at(10)).toMatchObject({ headTo: "foothills" });
  });

  it("a quester with a quest unfinished stays put rather than wander off its route", async () => {
    const { npc } = await optedIn({ hunt: { range: 1 }, quest: {}, travel: { route: "roam" } });
    const questId = Object.keys(server.world.quests)[0];
    npc.quests = [{ questId, isCompleted: false }];
    expect(senseQuest(npc)).toMatchObject({ settled: true });
  });

  it("a hunter leaves a mob in a pack alone and goes after a lonely one", async () => {
    const { socket, world, npc } = await optedIn({ hunt: { maxCrowd: 1 }, fight: {} });
    const mobs = Object.values<Anything>(world.npcs).filter(
      (n) =>
        n !== npc &&
        n.room?.name === npc.room.name &&
        !n.state.isDead &&
        !n.talks &&
        n.behaviors?.fight !== false &&
        !n.behaviors?.hunt,
    );
    const [packed, friend1, friend2, lonely] = mobs;
    for (const mob of [packed, friend1, friend2]) mob.behaviors = { fight: { starts: "onSight" } };
    /* A pack of three close by, a lone one further off */
    Object.assign(packed, { x: npc.x + 60, y: npc.y });
    Object.assign(friend1, { x: npc.x + 70, y: npc.y + 20 });
    Object.assign(friend2, { x: npc.x + 70, y: npc.y - 20 });
    Object.assign(lonely, { x: npc.x - 120, y: npc.y });
    /* Every other mob in the room keeps out of it */
    for (const mob of mobs.slice(4)) mob.behaviors = { fight: false };
    npc.threat = {};
    /* Whole, so it isn't resting from an earlier fight */
    npc.stats.hp = npc.stats.maxHp;
    await server.until(socket, () => !!npc.threatTargetId(), { maxMs: 3000 });
    expect(npc.threatTargetId()).toBe(lonely.id);
  });

  it("an adventurer invited to your party joins at once, and goes its way when the party ends", async () => {
    const { socket, player, world, npc } = await optedIn({
      hunt: {},
      quest: {},
      party: {},
      fight: {},
    });
    /* Set as an adventurer spawns; this one was given its behaviors after */
    npc.state.joinsParty = true;
    const joined = once(socket, "partyUpdate");
    socket.emit("inviteToParty", npc.id);
    await joined;
    await server.run(socket, 50);
    /* A member of the party, not anyone's companion: allied, and along with whoever invited it */
    expect(npc.partyId).toBe(player.partyId);
    expect(npc.state.ownerId).toBeFalsy();
    expect(isAlly(world, npc, player)).toBe(true);
    expect(npc.findLeader()).toBe(player);
    expect(npc.behaviors.quest).toBeFalsy();
    expect(world.partyState.parties[0]?.members?.length ?? 0).toBeGreaterThan(0);
    socket.emit("partyLeave");
    await server.run(socket, 100);
    expect(npc.partyId).toBeFalsy();
    expect(npc.findLeader()).toBeFalsy();
    expect(npc.behaviors.quest).toBeTruthy();
  });

  it("an item quest has it hunt what drops the item, and keep the item", async () => {
    const { npc } = await optedIn({ hunt: {}, quest: {} });
    npc.quests = [];
    acceptQuest(npc, "crab-claws");
    const plan = senseQuest(npc);
    expect(plan.keep).toEqual(["crabClaw"]);
    expect(plan.prey).toContain("crab");
  });

  it("a talk quest is done by walking up to the keeper it names", async () => {
    const keeper = Object.values<Anything>(server.world.npcs).find((n) => n.name === "tudwick");
    const { npc } = await optedIn({ hunt: { range: 1 }, quest: {} }, keeper.room.name);
    npc.quests = [];
    acceptQuest(npc, "find-tudwick");
    Object.assign(npc, { x: keeper.x + 30, y: keeper.y });
    const plan = senseQuest(npc);
    expect(plan.giver).toMatchObject({ id: keeper.id, intent: "talk" });
    const talk = { type: "talkTo", npcId: keeper.id } as const;
    const quest = server.world.quests["find-tudwick"];
    /* It takes a moment, the keeper turned to it, as with a player */
    performNpcAction(npc, talk, undefined);
    expect(npc.getPlayerQuestStatus(quest).isReady).toBe(false);
    expect(keeper.talkingIds).toContain(npc.id);
    npc.errand.doneAt = server.world.now();
    performNpcAction(npc, talk, undefined);
    expect(npc.getPlayerQuestStatus(quest).isReady).toBe(true);
    expect(keeper.talkingIds).not.toContain(npc.id);
  });

  it("refuses an NPC that trades without looting", () => {
    expect(() => checkBehaviorNeeds("pedlar", { trade: {} })).toThrow(/needs loot/);
    expect(() => checkBehaviorNeeds("pedlar", { trade: {}, loot: {} })).not.toThrow();
  });
});
